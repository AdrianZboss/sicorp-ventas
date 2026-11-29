/* Shared cloud adapter for the original SICORP interface. */
(function(){
'use strict';
if(document.getElementById('sicorp-cloud'))return;
const cfg={"url":"https://jooxurfzxumbyjdcmzjs.supabase.co","publishableKey":"sb_publishable_ZYRZ5ji-puffBS1P46VlWA_Z8pEstps","ownerEmail":"admin@sicorp-ventas.example.com"};
const native=!!(window.Native&&typeof Native.cloudSave==='function');
const clone=x=>JSON.parse(JSON.stringify(x));
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
function canonical(input){
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Historial inválido');
 const out={};
 for(const d of Object.keys(input).sort()){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Array.isArray(input[d]))throw Error('Fecha inválida');
  const seen=new Set(),rows=[];
  for(const x of input[d]){
   const id=String(x.id),v=x.v,q=x.q,p=catalog.find(p=>p.id===id);
   if(!p||!Number.isInteger(v)||!p.variants[v]||!Number.isSafeInteger(q)||q<1||seen.has(id+'|'+v))throw Error('Referencia inválida: '+id);
   seen.add(id+'|'+v);rows.push({id,v,q});
  }
  if(rows.length)out[d]=rows.sort((a,b)=>a.id.localeCompare(b.id)||a.v-b.v);
 }
 return out;
}
const encode=x=>JSON.stringify(canonical(x));
const empty=x=>!Object.keys(x).length;
const equal=(a,b)=>encode(a)===encode(b);
const uuid=()=>{const a=crypto.getRandomValues(new Uint8Array(16));a[6]=(a[6]&15)|64;a[8]=(a[8]&63)|128;const s=[...a].map(x=>x.toString(16).padStart(2,'0')).join('');return s.slice(0,8)+'-'+s.slice(8,12)+'-'+s.slice(12,16)+'-'+s.slice(16,20)+'-'+s.slice(20)};
const flat=o=>{const m=new Map();for(const [d,rs] of Object.entries(canonical(o)))for(const x of rs)m.set(d+'|'+x.id+'|'+x.v,x.q);return m};
function merge(b,l,r,initial){
 const base=flat(b),local=flat(l),remote=flat(r),out={},conflicts=[];
 for(const k of new Set([...base.keys(),...local.keys(),...remote.keys()])){
  const x=base.get(k)||0,y=local.get(k)||0,z=remote.get(k)||0;
  let n;
  if(y===x)n=z;else if(z===x)n=y;
  else if(initial){conflicts.push(k);n=y+z;}
  else if(y>x&&z>x)n=y+z-x;
  else if(y===z&&y>=x)n=y;
  else{conflicts.push(k);n=y;}
  if(!Number.isSafeInteger(n)||n<0)throw Error('Cantidad fuera de rango');
  if(n){const [d,id,v]=k.split('|');(out[d]??=[]).push({id,v:Number(v),q:n});}
 }
 return {records:canonical(out),conflicts};
}
let meta={base:null,pending:null,owner:null},session=null,epoch=0,busy=false,conflict=false,callbacks=new Map(),seq=0,timer,expiry;
let unlocked=false,locking=false,owner=null,accountId=null,refreshToken=null,sessionUntil=0, vaultKey=null,vaultSalt=null, vaultStore=null, vaultWrites=0,vaultFailed=false,vaultTail=Promise.resolve(),releaseBrowserLock=null;
let savedDraft=null,readOnly=false;
const names={deprati:'DEPRATI ROTONDA',pycca:'PYCCA'},fresh=()=>({records:{},meta:{base:null,pending:null,owner:null}});
let store='deprati',stores={deprati:fresh(),pycca:fresh()},switching=false,requestedStore=null,storeWarnings={};
function capture(){stores[store]={records:canonical(records),meta:clone(meta)};}
function resetStores(){store='deprati';stores={deprati:fresh(),pycca:fresh()};switching=false;requestedStore=null;storeWarnings={};}
function loadStore(id){store=id;records=clone(stores[id].records);meta=clone(stores[id].meta);meta.owner=owner;last=clone(records);}
function registrationItems(items,units){
 if(!Array.isArray(items)||!items.length)return null;
 const seen=new Set();let count=0;const result=[];
 for(const item of items){
  const id=String(item?.id),v=item?.v,q=item?.q,p=catalog.find(x=>String(x.id)===id);
  if(!p||!Number.isInteger(v)||!p.variants[v]||!Number.isSafeInteger(q)||q<1||q>999999||seen.has(id+'|'+v))return null;
  seen.add(id+'|'+v);count+=q;result.push({id,v,q});
 }
 return count===units?result:null;
}
function eventList(v){
 if(v==null)return [];
 if(!Array.isArray(v))throw Error('Registro de horas inválido');
 const seen=new Set();
 return v.map(x=>{if(!x||typeof x.id!=='string'||!/^[0-9a-f-]{36}$/.test(x.id)||seen.has(x.id)||!/^\d{4}-\d{2}-\d{2}$/.test(x.sale_date)||!Number.isFinite(Date.parse(x.registered_at))||!Number.isSafeInteger(x.units)||x.units<1)throw Error('Registro de horas inválido');seen.add(x.id);return {id:x.id,sale_date:x.sale_date,registered_at:new Date(x.registered_at).toISOString(),units:x.units,...(registrationItems(x.items,x.units)?{items:registrationItems(x.items,x.units)}:{})};});
}
function mergeEvents(...groups){return [...new Map(groups.flat().map(x=>[x.id,x])).values()].sort((a,b)=>b.registered_at.localeCompare(a.registered_at)).slice(0,250);}
function readStore(v){return v?{records:canonical(v.records||{}),meta:validMeta(v.meta||{})}:fresh();}
const vaultName='sicorp.account.v3', encoder=new TextEncoder(),decoder=new TextDecoder();
const b64=bytes=>{let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s);};
const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const random=n=>crypto.getRandomValues(new Uint8Array(n));
function readNative(id='deprati'){
 const m=JSON.parse((id==='pycca'?Native.cloudPyccaMeta():Native.cloudMeta())||'{}');
 const r=canonical(JSON.parse((id==='pycca'?Native.cloudPyccaRead():Native.read())||'{}'));
 const v={base:null,pending:null,owner:m.owner||null};
 if(m.base){if(!Number.isSafeInteger(m.base.revision))throw Error('Revisión local inválida');v.base={revision:m.base.revision,records:canonical(m.base.records)};}
 if(m.pending)v.pending={...m.pending,records:canonical(m.pending.records),events:eventList(m.pending.events)};
 v.events=eventList(m.events);v.eventLog=eventList(m.eventLog);return {records:r,meta:v};
}
function validMeta(m){
 if(!m||typeof m!=='object')throw Error('Metadatos inválidos');
 const out={base:null,pending:null,owner:m.owner||null};
 if(m.base){if(!Number.isSafeInteger(m.base.revision)||m.base.revision<0)throw Error('Revisión inválida');out.base={revision:m.base.revision,records:canonical(m.base.records)};}
 if(m.pending){if(typeof m.pending.id!=='string'||!Number.isSafeInteger(m.pending.expected))throw Error('Operación inválida');out.pending={...m.pending,records:canonical(m.pending.records),events:eventList(m.pending.events)};}
 out.events=eventList(m.events);out.eventLog=eventList(m.eventLog);return out;
}
function getVault(){if(native){const raw=Native.cloudVaultRead();return {raw:raw||null,store:'native'};}
 const temporary=sessionStorage.getItem(vaultName);if(temporary)return {raw:temporary,store:'session'};
 const permanent=localStorage.getItem(vaultName);return {raw:permanent,store:permanent?'local':null};
}
function writeVault(raw,mode){
 if(native){if(!Native.cloudVaultWrite(raw))throw Error('No se pudo guardar la sesión local');return;}
 (mode==='local'?localStorage:sessionStorage).setItem(vaultName,raw);
}
function clearVault(mode){if(native){Native.cloudVaultWrite('');return;}(mode==='local'?localStorage:sessionStorage).removeItem(vaultName);}
async function derive(secret,salt){
 if(native)return Native.cloudVaultKey(secret,b64(salt));
 if(!crypto.subtle)throw Error('Este navegador no permite almacenamiento cifrado');
 const key=await crypto.subtle.importKey('raw',encoder.encode(secret),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},key,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function seal(key,salt,value){
 const iv=random(12),plain=JSON.stringify(value);
 const cipher=native?Native.cloudVaultCipher(true,key,b64(iv),plain):b64(new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,encoder.encode(plain))));
 if(!cipher)throw Error('No se pudo cifrar');
 return JSON.stringify({v:1,salt:b64(salt),iv:b64(iv),cipher});
}
async function unseal(secret,raw){
 const envelope=JSON.parse(raw);if(envelope.v!==1)throw Error('Copia incompatible');
 const salt=unb64(envelope.salt),key=await derive(secret,salt);
 if(!key)throw Error('Clave inválida');
 const iv=unb64(envelope.iv);
 const plain=native?Native.cloudVaultCipher(false,key,envelope.iv,envelope.cipher):decoder.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv},key,unb64(envelope.cipher)));
 if(!plain)throw Error('Clave inválida');
 const data=JSON.parse(plain);if(!data.owner||typeof data.owner!=='string')throw Error('Copia inválida');
 return {data,key,salt};
}
async function acquireBrowserLock(){
 if(native||releaseBrowserLock)return true;
 if(!navigator.locks)return false;
 return new Promise((resolve,reject)=>{navigator.locks.request('sicorp-account-v3',{ifAvailable:true},lock=>{if(!lock){resolve(false);return;}return new Promise(release=>{releaseBrowserLock=release;resolve(true);});}).catch(reject);});
}
function freeBrowserLock(){if(releaseBrowserLock){releaseBrowserLock();releaseBrowserLock=null;}}
function queueVault(){
 if(!unlocked||readOnly||!vaultKey||!vaultStore)return false;
 const key=vaultKey,salt=vaultSalt,mode=vaultStore;
 capture();const value={owner,accountId,refreshToken,verifiedAt:Date.now(),draft:savedDraft,...(native?{}:{records:stores.deprati.records,meta:stores.deprati.meta,pycca:stores.pycca})};
 vaultWrites++;
 vaultTail=vaultTail.catch(()=>{}).then(async()=>{const raw=await seal(key,salt,value);writeVault(raw,mode);vaultFailed=false;}).catch(err=>{vaultFailed=true;status('No se pudo guardar la copia local. Mantén abierta la aplicación.');throw err;}).finally(()=>{vaultWrites--;});
 vaultTail.catch(()=>{});return true;
}
async function flushVault(){await vaultTail;if(vaultFailed)throw Error('Copia local no confirmada');}
records={};let last={};
const element=(tag,t)=>{const n=document.createElement(tag);if(t!==undefined)n.textContent=t;return n;};
const style=element('style');style.textContent=`
#sicorp-cloud{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:10px}
#sicorp-cloud button{min-height:40px;padding:8px 12px;border-radius:12px;background:var(--selected);color:var(--accent)}
#sicorp-cloud-status{flex:1;font-size:12px;color:var(--muted)}
html[data-sicorp-theme] #sicorp-cloud-login{box-sizing:border-box;width:min(calc(100vw - 32px),420px);max-width:calc(100vw - 32px);max-height:calc(100vh - 28px);max-height:calc(100dvh - 28px);margin:auto;padding:0;overflow:auto;border:1px solid var(--line);border-radius:24px;background:var(--surface);color:var(--text);box-shadow:0 18px 64px #0003}
html[data-sicorp-theme] #sicorp-cloud-login::backdrop{background:var(--canvas);opacity:1}
#sicorp-cloud-login form{display:grid;gap:12px;margin:0;padding:26px;position:relative;text-align:left}
#sicorp-cloud-login .login-top{display:flex;justify-content:flex-end}
#sicorp-cloud-login .login-theme{min-height:40px;padding:6px 12px;border:1px solid var(--line);border-radius:12px;background:var(--soft);color:var(--text);font-size:12px}
#sicorp-cloud-login .login-mark{display:grid;place-items:center;margin:0 auto;width:58px;height:58px;border-radius:17px;background:var(--navy);color:var(--on-primary)}
#sicorp-cloud-login .login-mark svg{width:30px;height:30px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
#sicorp-cloud-login .login-brand{margin:0;text-align:center;color:var(--text);font:800 27px/1.15 system-ui,sans-serif;letter-spacing:-.8px}
#sicorp-cloud-login .login-brand span{display:block;color:var(--muted);font:500 13px/1.7 system-ui,sans-serif;letter-spacing:0;margin-top:4px}
#sicorp-cloud-login .login-rule{height:1px;background:var(--line);margin:4px 0}
#sicorp-cloud-login .login-welcome{margin:0;font-size:20px;font-weight:750}
#sicorp-cloud-login .login-label{display:flex;align-items:center;justify-content:space-between;gap:8px;color:var(--text);font-size:13px;font-weight:650}
html[data-sicorp-theme] #sicorp-cloud-login input[type=password]{box-sizing:border-box;width:100%;margin:0;min-height:54px;padding:10px 15px;background:var(--soft);color:var(--text);border:1px solid var(--line);border-radius:13px;font:600 20px/1.2 system-ui,sans-serif;letter-spacing:3px;outline:none}
#sicorp-cloud-login input[type=password]::placeholder{color:var(--muted);font-size:13px;letter-spacing:0;font-weight:400}
#sicorp-cloud-login input[type=password]:focus{border-color:var(--focus);box-shadow:0 0 0 2px var(--selected)}
#sicorp-cloud-login button{box-sizing:border-box;min-height:46px;margin:0}
#sicorp-cloud-login button:focus-visible{outline:2px solid var(--focus);outline-offset:3px}
#sicorp-cloud-login .login-keyboard{width:auto;min-height:32px;padding:5px 9px;border:1px solid var(--line);background:var(--soft);color:var(--accent);border-radius:9px;font-size:11px;font-weight:700}
#sicorp-cloud-login .login-enter{width:100%;border:0;border-radius:14px;background:var(--navy);color:var(--on-primary);font-size:15px;font-weight:750;min-height:52px}
#sicorp-cloud-login .login-enter:disabled{opacity:.55}
#sicorp-cloud-login .login-local{width:100%;border:1px solid var(--line);background:var(--soft);color:var(--muted);border-radius:14px;font-size:12px}
#sicorp-cloud-login .login-message{margin:0;min-height:18px;font-size:13px;line-height:1.4;color:var(--muted);white-space:pre-wrap;overflow-wrap:anywhere}
#sicorp-cloud-login .login-foot{display:flex;align-items:center;justify-content:center;gap:6px;color:var(--muted);font-size:11px;padding-top:4px}
#sicorp-cloud-login .login-trust{display:flex;align-items:center;gap:9px;font-size:12px;color:var(--text);font-weight:500}
#sicorp-cloud-login .login-trust input{width:20px;min-height:20px;accent-color:var(--accent);padding:0;margin:0;flex:none}
#sicorp-cloud-login [hidden],#sicorp-cloud [hidden]{display:none!important}
@media(max-height:550px){#sicorp-cloud-login form{gap:8px;padding:15px 20px}#sicorp-cloud-login .login-mark{width:44px;height:44px}#sicorp-cloud-login .login-mark svg{width:24px;height:24px}}
`;
document.head.append(style);
const bar=element('div');bar.id='sicorp-cloud';const badge=element('span');badge.id='sicorp-cloud-status';const syncButton=element('button','Conectar nube'),logoutButton=element('button','Cerrar sesión');syncButton.type=logoutButton.type='button';logoutButton.hidden=true;bar.append(badge,syncButton,logoutButton);document.querySelector('header').append(bar);
const login=element('dialog');login.id='sicorp-cloud-login';
const form=element('form'),title=element('h2','SICORP Ventas'),msg=element('p','Accede a tu cuenta para continuar.'),pass=element('input'),enter=element('button','Iniciar sesión'),local=element('button','Continuar sin conexión');
const top=element('div'),themeButton=element('button'),mark=element('div'),brandLine=element('span','Gestión de ventas'),rule=element('div'),welcome=element('h3','Bienvenido'),labelRow=element('div'),label=element('label','Clave de acceso'),keyboard=element('button','ABC'),foot=element('div');
top.className='login-top';themeButton.type='button';themeButton.className='login-theme';top.append(themeButton);
function updateLoginTheme(){const dark=document.documentElement.dataset.sicorpTheme==='dark';themeButton.textContent=dark?'☀ Claro':'☾ Oscuro';themeButton.setAttribute('aria-label',dark?'Cambiar inicio a modo claro':'Cambiar inicio a modo oscuro');}
themeButton.onclick=()=>{document.getElementById('sicorpThemeToggle')?.click();updateLoginTheme();};
new MutationObserver(updateLoginTheme).observe(document.documentElement,{attributes:true,attributeFilter:['data-sicorp-theme']});updateLoginTheme();
mark.className='login-mark';mark.setAttribute('aria-hidden','true');mark.innerHTML='<svg viewBox="0 0 24 24"><path d="M4 20h16M6 16v-5m6 5V5m6 11V8"/><path d="m5 7 7-4 7 2"/></svg>';
title.className='login-brand';title.id='sicorp-login-title';title.append(brandLine);login.setAttribute('aria-labelledby',title.id);
rule.className='login-rule';rule.setAttribute('aria-hidden','true');welcome.className='login-welcome';
labelRow.className='login-label';label.htmlFor='sicorp-login-key';keyboard.type='button';keyboard.className='login-keyboard';keyboard.setAttribute('aria-label','Cambiar a teclado completo');labelRow.append(label,keyboard);
pass.id='sicorp-login-key';pass.type='password';pass.inputMode='numeric';pass.setAttribute('enterkeyhint','go');pass.autocapitalize='off';pass.spellcheck=false;pass.required=true;pass.autocomplete='off';pass.placeholder='Introduce tu clave';pass.setAttribute('aria-label','Clave maestra');pass.setAttribute('aria-describedby','sicorp-login-message');
keyboard.onclick=()=>{const numeric=pass.inputMode==='numeric';pass.inputMode=numeric?'text':'numeric';keyboard.textContent=numeric?'123':'ABC';keyboard.setAttribute('aria-label',numeric?'Cambiar a teclado numérico':'Cambiar a teclado completo');pass.focus();};
msg.id='sicorp-login-message';msg.className='login-message';msg.setAttribute('role','status');
enter.type='submit';enter.className='login-enter';local.type='button';local.className='login-local';local.hidden=true;
foot.className='login-foot';foot.append(element('span','🔒'),element('span','Acceso privado'));foot.setAttribute('aria-hidden','true');
const trust=element('input'),trustLabel=element('label',' Guardar copia cifrada en este dispositivo personal'),trustHelp=element('p','En equipos compartidos, no actives esta opción. Los cambios sin conexión se conservan en esta pestaña hasta sincronizar.');
trust.type='checkbox';trust.id='sicorp-trusted-device';trustLabel.htmlFor=trust.id;trustLabel.prepend(trust);trustLabel.className='login-trust';trustHelp.className='login-message';trustLabel.hidden=trustHelp.hidden=native;
try{trust.checked=!native&&getVault().store==='local';}catch{}
const bioSupported=native&&typeof Native.biometricAvailable==='function'&&Native.biometricAvailable();
 const bioButton=element('button','Acceder con huella / biometría'),bioLabel=element('label'),bioCheck=element('input');
 bioButton.type='button';bioButton.className='login-local';bioButton.hidden=true;bioCheck.type='checkbox';bioLabel.className='login-trust';bioLabel.append(bioCheck,document.createTextNode('Activar biometría en este dispositivo'));bioLabel.hidden=true;
 let bioWaiting=false;
 function refreshBio(){const ready=bioSupported&&Native.biometricEnabled();bioButton.hidden=!ready;bioLabel.hidden=!bioSupported||ready;bioCheck.checked=false;bioButton.disabled=false;bioWaiting=false;}
 bioButton.onclick=()=>{if(!bioSupported||!login.open||enter.disabled||bioWaiting)return;bioWaiting=true;bioButton.disabled=true;msg.textContent='Verifica tu identidad en el dispositivo.';Native.biometricUnlock();};
 window.sicorpBioResult=(kind,ok,value)=>{
  if(kind==='unlock'){bioWaiting=false;bioButton.disabled=false;if(!login.open||enter.disabled)return;if(ok){pass.value=value;form.requestSubmit(enter);}else{refreshBio();msg.textContent=value||'Usa tu clave para continuar.';}}
  else if(kind==='enroll'){if(unlocked)notify(ok?'Biometría activada en este dispositivo.':value||'No se activó la biometría.');}
 };
 
const previousDialog=element('dialog'),previousForm=element('form'),previousTitle=element('h2','Conservar tus ventas'),previousHelp=element('p'),previousLabel=element('label','Clave anterior de este dispositivo'),previousPass=element('input'),previousStatus=element('p'),previousOk=element('button','Confirmar y continuar'),previousCancel=element('button','Cancelar');
previousDialog.id='sicorp-rekey-dialog';previousTitle.id='sicorp-rekey-title';previousDialog.setAttribute('aria-labelledby',previousTitle.id);previousLabel.htmlFor='sicorp-previous-key';previousPass.id='sicorp-previous-key';previousPass.type='password';previousPass.autocomplete='off';previousPass.spellcheck=false;previousPass.autocapitalize='off';previousOk.type='submit';previousOk.className='full primary';previousCancel.type='button';previousCancel.className='full';previousStatus.setAttribute('role','status');
previousForm.append(previousTitle,previousHelp,previousLabel,previousPass,previousStatus,previousOk,previousCancel);previousDialog.append(previousForm);document.body.append(previousDialog);
function askPreviousKey(raw,workspace,opened=null){
 return new Promise(resolve=>{
  let done=false;
  const finish=v=>{if(done)return;done=true;previousPass.value='';previousStatus.textContent='';previousDialog.close();resolve(v);};
  previousHelp.textContent=opened?'Tu cuenta personal se ha renovado. Conserva la copia cifrada de este dispositivo y vincúlala al mismo espacio de ventas.':'Tu nueva clave es válida. Introduce la clave con la que se guardó la copia de este dispositivo. Solo se solicita una vez; no se borrarán las ventas.';
  previousLabel.hidden=previousPass.hidden=!!opened;previousPass.required=!opened;previousPass.value='';previousStatus.textContent='';previousOk.disabled=false;
  previousForm.onsubmit=async e=>{e.preventDefault();if(done||previousOk.disabled)return;previousOk.disabled=true;previousStatus.textContent='Protegiendo tu copia…';
   try{const result=opened||await unseal(previousPass.value,raw);if(done)return;if(result.data.owner!==workspace)throw Error('workspace');finish(result);}
   catch{if(!done){previousPass.value='';previousStatus.textContent='No se pudo abrir la copia con esa clave. Prueba la clave anterior de este dispositivo. No se ha eliminado ningún dato.';previousPass.focus();}}
   finally{if(!done)previousOk.disabled=false;}
  };
  previousCancel.onclick=()=>finish(null);previousDialog.oncancel=e=>{e.preventDefault();finish(null);};previousDialog.showModal();if(!opened)previousPass.focus();
 });
}
form.append(top,mark,title,rule,welcome,msg,labelRow,pass,trustLabel,trustHelp,bioLabel,enter,bioButton,local,foot);login.append(form);document.body.append(login);
login.addEventListener('cancel',e=>e.preventDefault());local.onclick=()=>{};
function status(s){badge.textContent=s;}
function save(){
 try{
  if(!unlocked||readOnly)return false;
 const v=canonical(records);meta.owner=owner;
  if(native){const ok=store==='pycca'?Native.cloudPyccaSave(JSON.stringify(v),JSON.stringify(meta)):Native.cloudSave(JSON.stringify(v),JSON.stringify(meta));if(!ok)throw Error('No se pudo guardar');capture();}
  else if(!queueVault())throw Error('No se pudo preparar copia local');
  last=clone(v);paintStores();return true;
 }catch(e){return false;}
}
function rollbackLocal(){records=clone(last);render();}
function dirty(){return !!meta.pending||!!meta.events?.length||!meta.base||!equal(records,meta.base.records);}
function pendingStores(){return Object.keys(names).some(id=>{const s=id===store?{records,meta}:stores[id];return !!s.meta.pending||!!s.meta.events?.length||(s.meta.base?!equal(s.records,s.meta.base.records):!empty(s.records));});}
function showLogin(){if(storeDialog.open)storeDialog.close();if(analytics.open)analytics.close();if(moveDialog.open)moveDialog.close();moveProduct.replaceChildren();moveOrigin=null;analyticsBody.replaceChildren();refreshBio();
 if(!login.open){pass.inputMode='numeric';keyboard.textContent='ABC';keyboard.setAttribute('aria-label','Cambiar a teclado completo');pass.value='';login.showModal();}else pass.value='';
}
// Idle policy applies equally to Android and every browser storage mode.
const idleOptions=[5,10,15,30,60];
let idleMinutes=5,idleDeadline=0;
// Android elapsedRealtime includes deep sleep; web uses an absolute wall-clock deadline.
const idleNow=()=>native&&typeof Native.idleElapsedRealtime==='function'?Number(Native.idleElapsedRealtime()):Date.now();
try{const n=Number(localStorage.getItem('sicorp.idle.minutes'));if(idleOptions.includes(n))idleMinutes=n;}catch{}
const security=element('label','Bloqueo automático: '),idleSelect=element('select');
security.id='sicorp-idle-settings';security.hidden=true;idleSelect.setAttribute('aria-label','Minutos de inactividad');
for(const n of idleOptions){const option=element('option',n===60?'1 hora':n+' min');option.value=String(n);idleSelect.append(option);}
idleSelect.value=String(idleMinutes);security.append(idleSelect);bar.append(security);
let showIdleCounter=true;
try{showIdleCounter=localStorage.getItem('sicorp.idle.counter')!=='off';}catch{}
const idleChip=element('span'),idleChipText=element('span','Bloqueo en'),idleChipValue=element('span','05:00');
idleChip.id='sicorp-idle-chip';idleChip.hidden=true;idleChip.setAttribute('role','timer');idleChip.setAttribute('aria-label','Tiempo restante para el bloqueo automático');
idleChipValue.id='sicorp-idle-remaining';idleChip.append(idleChipText,idleChipValue);bar.prepend(idleChip);
const idlePreference=element('label','Mostrar contador de sesión'),idlePreferenceInput=element('input');
idlePreference.id='sicorp-idle-preference';idlePreferenceInput.type='checkbox';idlePreferenceInput.checked=showIdleCounter;idlePreference.prepend(idlePreferenceInput);idlePreference.hidden=true;bar.append(idlePreference);
function paintIdle(left){
 const seconds=Math.max(0,Math.ceil(left/1000)),mm=String(Math.floor(seconds/60)).padStart(2,'0'),ss=String(seconds%60).padStart(2,'0');
 idleChipValue.textContent=mm+':'+ss;idleChip.classList.toggle('expiring',seconds<=30);idleChip.hidden=!unlocked||locking||!showIdleCounter||document.hidden;
}
idlePreferenceInput.onchange=()=>{showIdleCounter=idlePreferenceInput.checked;try{localStorage.setItem('sicorp.idle.counter',showIdleCounter?'on':'off');}catch{}checkIdle();};
const counterStyle=element('style');counterStyle.textContent='#sicorp-idle-chip{display:inline-flex;align-items:center;gap:6px;min-height:32px;padding:4px 10px;border-radius:99px;background:var(--soft);border:1px solid var(--line);color:var(--muted);font-size:11px;font-weight:650;white-space:nowrap}#sicorp-idle-remaining{color:var(--accent);font-size:14px;font-weight:800;font-variant-numeric:tabular-nums}#sicorp-idle-chip.expiring{border-color:#b7791f}#sicorp-idle-chip.expiring #sicorp-idle-remaining{color:var(--text)}#sicorp-idle-preference{display:inline-flex;align-items:center;gap:5px;font-size:11px;color:var(--muted)}#sicorp-idle-preference input{width:16px;height:16px;min-height:0;accent-color:var(--accent);margin:0}#sicorp-idle-chip[hidden],#sicorp-idle-preference[hidden]{display:none!important}';document.head.append(counterStyle);
const idleDialog=element('dialog'),idleTitle=element('h2','Tu sesión está por bloquearse'),idleCount=element('p','00:30'),idleHelp=element('p','Tus ventas guardadas y la selección pendiente se conservarán. Vuelve a ingresar tu clave para acceder.'),keep=element('button','Mantener sesión activa'),lockNow=element('button','Bloquear ahora');
idleDialog.id='sicorp-idle-warning';idleTitle.id='sicorp-idle-title';idleDialog.setAttribute('aria-labelledby',idleTitle.id);idleCount.id='sicorp-idle-count';keep.type=lockNow.type='button';keep.className='full primary';lockNow.className='full';idleDialog.append(idleTitle,idleCount,idleHelp,keep,lockNow);document.body.append(idleDialog);
const idleStyle=element('style');idleStyle.textContent='#sicorp-idle-settings{font-size:12px;color:var(--muted);display:flex;align-items:center;gap:5px}#sicorp-idle-settings[hidden]{display:none!important}#sicorp-idle-settings select{background:var(--surface);color:var(--text);border:1px solid var(--line);border-radius:9px;padding:7px}#sicorp-idle-warning{width:min(360px,calc(100vw - 36px));box-sizing:border-box;background:var(--surface);color:var(--text);text-align:center}#sicorp-idle-warning::backdrop{background:#0009}#sicorp-idle-count{font-size:36px;font-weight:800;font-variant-numeric:tabular-nums;margin:12px 0}#sicorp-idle-warning button{margin-top:8px}';document.head.append(idleStyle);
const privacy=element('dialog'),privacyText=element('p','Verificando seguridad de la sesión…');privacy.id='sicorp-idle-privacy';privacy.append(privacyText);document.body.append(privacy);privacy.addEventListener('cancel',e=>e.preventDefault());
const privacyStyle=element('style');privacyStyle.textContent='#sicorp-idle-privacy{background:var(--surface);color:var(--text);border:1px solid var(--line);text-align:center;width:min(350px,calc(100vw - 36px))}#sicorp-idle-privacy::backdrop{background:var(--canvas);opacity:1}';document.head.append(privacyStyle);
function coverIdle(){if(!privacy.open)privacy.showModal();}
function uncoverIdle(){if(privacy.open)privacy.close();}
function hideIdle(){if(idleDialog.open)idleDialog.close();}
function stopIdle(){clearTimeout(timer);idleDeadline=0;idleChip.hidden=true;idlePreference.hidden=true;hideIdle();uncoverIdle();}
function checkIdle(){
 clearTimeout(timer);
 if(!unlocked||locking||!idleDeadline)return;
 const left=idleDeadline-idleNow();
 if(left<=0){idleChip.hidden=true;coverIdle();endSession(true);return;}
 paintIdle(left);
 if(document.hidden){coverIdle();}else{uncoverIdle();}
 if(left<=30000&&!document.hidden){
  idleCount.textContent='00:'+String(Math.ceil(left/1000)).padStart(2,'0');
  if(!idleDialog.open)idleDialog.showModal();
 }
 const next=(!document.hidden&&showIdleCounter)?Math.min(1000,left):left>30000?left-30000:Math.min(1000,left);
 timer=setTimeout(checkIdle,next);
}
function resetIdle(){
 if(!unlocked||locking)return;
 if(idleDeadline&&idleNow()>=idleDeadline){checkIdle();return;}
 idleDeadline=idleNow()+idleMinutes*60000;hideIdle();checkIdle();
}
function idleActivity(ev){
 if(!unlocked)return;
 if(locking||(idleDeadline&&idleNow()>=idleDeadline)){ev.preventDefault();ev.stopImmediatePropagation();checkIdle();return;}
 if(ev.isTrusted&&!document.hidden&&!privacy.open&&!idleDialog.open)resetIdle();
}
for(const ev of ['pointerdown','pointermove','keydown','input','wheel','click'])document.addEventListener(ev,idleActivity,{capture:true,passive:false});
idleDialog.addEventListener('cancel',e=>e.preventDefault());
keep.onclick=resetIdle;lockNow.onclick=()=>endSession(true);
idleSelect.onchange=()=>{if(!idleOptions.includes(Number(idleSelect.value)))return;idleMinutes=Number(idleSelect.value);try{localStorage.setItem('sicorp.idle.minutes',String(idleMinutes));}catch{}resetIdle();};
// A return/focus event only checks expiration: it must never reset the deadline.
function returnCheck(){checkIdle();return true;}
document.addEventListener('visibilitychange',returnCheck);document.addEventListener('freeze',()=>{if(unlocked)coverIdle();});document.addEventListener('resume',returnCheck);window.addEventListener('pageshow',returnCheck);window.addEventListener('focus',returnCheck);
if(!native&&window.parent!==window){try{window.parent.addEventListener('focus',returnCheck);window.parent.addEventListener('pageshow',returnCheck);window.parent.document.addEventListener('visibilitychange',returnCheck);}catch{}}
window.sicorpCheckIdle=returnCheck;
async function endSession(automatic){
 if(!unlocked||locking)return;
 if(readOnly){
 const old=session;epoch++;busy=false;stopIdle();unlocked=false;locking=false;readOnly=false;session=null;refreshToken=null;sessionUntil=0;owner=null;accountId=null;records={};last={};meta={base:null,pending:null,owner:null};resetStores();security.hidden=true;evidence.hidden=true;fileList.replaceChildren();logoutButton.hidden=true;syncButton.textContent='Iniciar sesión';status('Acceso privado');freeBrowserLock();if($('modal')?.open)$('modal').close();if(privacy.open)privacy.close();if(idleDialog.open)idleDialog.close();render();showLogin();if(old)request('/auth/v1/logout?scope=local','POST',null,old.access_token).catch(()=>{});return;
 }
 const draft=window.sicorpCaptureDraft?.()||null;if(draft)draft.store=store;
 const pending=pendingStores(),old=session;
 if(!automatic&&pending&&!confirm('Hay cambios pendientes. Se conservarán en este dispositivo'+(!native&&vaultStore==='session'?' mientras esta pestaña siga abierta':'')+'. ¿Bloquear el acceso?'))return;
 if(automatic)coverIdle();
 locking=true;logoutButton.disabled=true;keep.disabled=lockNow.disabled=true;const e=++epoch;busy=false;clearTimeout(timer);clearTimeout(expiry);
 savedDraft=draft;
 try{if(native&&!save())throw Error('Copia local no confirmada');if(!queueVault())throw Error('Copia local no confirmada');await flushVault();}
 catch{savedDraft=null;locking=false;logoutButton.disabled=false;keep.disabled=lockNow.disabled=false;if(automatic){coverIdle();privacyText.textContent='Protegiendo tus ventas. Reintentando el guardado local…';clearTimeout(timer);timer=setTimeout(()=>endSession(true),5000);}else{idleDeadline=0;status('No se pudo guardar. La sesión sigue abierta para proteger tus ventas.');resetIdle();}return;}
 if(e!==epoch)return;
 const mode=vaultStore;
 if(!native&&mode==='session'&&!pending&&!draft){try{clearVault(mode);}catch{}if(old)request('/auth/v1/logout?scope=local','POST',null,old.access_token).catch(()=>{});}
 stopIdle();savedDraft=null;security.hidden=true;keep.disabled=lockNow.disabled=false;
 unlocked=false;locking=false;logoutButton.disabled=false;session=null;refreshToken=null;sessionUntil=0;owner=null;accountId=null;readOnly=false;vaultKey=null;vaultSalt=null;vaultStore=null;vaultFailed=false;records={};last={};meta={base:null,pending:null,owner:null};resetStores();conflict=false;
 if($('modal')?.open)$('modal').close();$('restoretext').value='';render();
 evidence.hidden=true;fileList.replaceChildren();file.value='';syncButton.textContent='Iniciar sesión';logoutButton.hidden=true;status('Acceso privado');freeBrowserLock();showLogin();msg.textContent=automatic?'Sesión bloqueada por seguridad. Introduce tu clave para continuar.':'Introduce tu clave para acceder a tu cuenta.';
}
window.addEventListener('beforeunload',e=>{if(!native&&(vaultWrites||vaultFailed||(unlocked&&vaultStore==='session'&&pendingStores()))){e.preventDefault();e.returnValue='';}});
window.sicorpCloudReceive=(id,code,body)=>{const f=callbacks.get(id);if(f){callbacks.delete(id);f(Number(code),body);}};
async function request(path,method='GET',body=null,token=session?.access_token){
 let code,raw;
 if(native){
  [code,raw]=await new Promise((resolve,reject)=>{const id=String(++seq);const t=setTimeout(()=>{callbacks.delete(id);reject(Error('Tiempo de conexión agotado'));},35000);callbacks.set(id,(c,b)=>{clearTimeout(t);resolve([c,b]);});try{Native.cloudRequest(id,path,method,token||'',body===null?'':JSON.stringify(body));}catch(e){clearTimeout(t);callbacks.delete(id);reject(e);}});
 }else{
  const ctrl=new AbortController(),t=setTimeout(()=>ctrl.abort(),25000);
  try{const r=await fetch(cfg.url+path,{method,headers:{apikey:cfg.publishableKey,...(token?{Authorization:'Bearer '+token}:{}),...(body!==null?{'Content-Type':'application/json'}:{})},body:body===null?undefined:JSON.stringify(body),credentials:'omit',cache:'no-store',signal:ctrl.signal,referrerPolicy:'no-referrer'});code=r.status;raw=await r.text();}finally{clearTimeout(t);}
 }
 if(code<200||code>=300){const e=Error('Conexión rechazada ('+code+')');e.code=code;throw e;}
 return raw?JSON.parse(raw):null;
}
function commercialWorkspace(s){
 const u=s?.user,m=u?.app_metadata;
 if(!s?.access_token||!s.refresh_token||!u?.id||m?.sicorp_control===true)throw Error('Cuenta no autorizada');
 if(m?.sicorp_commercial===true&&typeof m.sicorp_workspace==='string'&&/^[a-f0-9-]{36}$/i.test(m.sicorp_workspace))return m.sicorp_workspace;
 if(m?.sicorp_admin===true)return u.id;
 throw Error('Cuenta no autorizada');
}
function acceptSession(s,expected,expectedAccount){
 const workspace=commercialWorkspace(s);
 if((expected&&workspace!==expected)||(expectedAccount&&s.user.id!==expectedAccount))throw Error('Cuenta no autorizada');
 session=s;owner=workspace;accountId=s.user.id;readOnly=s.user.app_metadata?.sicorp_commercial!==true;refreshToken=s.refresh_token;sessionUntil=Date.now()+Math.max(1,Number(s.expires_in)||3600)*1000;
}
async function commercialLogin(secret){
 const loginWith=email=>request('/auth/v1/token?grant_type=password','POST',{email,password:secret},'');
 try{return await loginWith(cfg.ownerEmail);}
 catch(e){if(e.code!==400&&e.code!==401)throw e;return loginWith('personal@sicorp-ventas.example.com');}
}
async function ensureSession(e){
 if(session&&Date.now()<sessionUntil-60000)return true;
 if(!refreshToken)throw Error('Conecta e inicia sesión para renovar el acceso');
 const s=await request('/auth/v1/token?grant_type=refresh_token','POST',{refresh_token:refreshToken},'');
 if(e!==epoch||!unlocked)return false;
 acceptSession(s,owner,accountId);if(readOnly)return true;if(!queueVault())throw Error('No se pudo guardar la sesión renovada');await flushVault();
 evidence.hidden=false;return true;
}
async function pull(){const rows=await request(store==='pycca'?'/rest/v1/sicorp_pycca_history?select=revision,records':'/rest/v1/sicorp_history?select=revision,records');if(!Array.isArray(rows)||rows.length>1)throw Error('Respuesta de historial inválida');return rows.length?{revision:Number(rows[0].revision),records:canonical(rows[0].records)}:{revision:0,records:{}};}
function adopt(remote){
 if(!Number.isSafeInteger(remote.revision)||remote.revision<0)throw Error('Revisión inválida');
 const prevMeta=clone(meta),prev=clone(records);
 let result;
 if(!meta.base){
  if(empty(records)||equal(records,remote.records))result={records:remote.records,conflicts:[]};
  else result=merge({},records,remote.records,true);
  if(result.conflicts.length&&!confirm('El historial de este teléfono y la nube contienen las mismas fechas y productos. ¿Son ventas independientes que deseas SUMAR? Si son copias, cancela. No se sobrescribirá nada.')){conflict=true;status('Importación pendiente: historial coincidente.');return false;}
 }else{
  result=merge(meta.base.records,records,remote.records,false);
  if(result.conflicts.length){conflict=true;status('Conflicto de cantidades: no se ha sobrescrito ningún historial.');return false;}
 }
 meta.base=clone(remote);meta.pending=null;records=result.records;conflict=false;
 if(!save()){meta=prevMeta;records=prev;throw Error('No se pudo guardar el historial');}render();return true;
}
async function sync(){
 if(!unlocked||locking||busy||conflict||switching)return;
 if(idleDeadline&&idleNow()>=idleDeadline){checkIdle();return;}
 if(readOnly){await syncGuest();return;}
 if(!native&&navigator.onLine===false){status('Sin conexión · ventas guardadas localmente');return;}
 busy=true;const e=epoch;status('Sincronizando…');
 try{
  if(!await ensureSession(e)||e!==epoch)return;
  await flushVault();if(e!==epoch||!unlocked)return;
  // Resolve ambiguous previous requests before pulling a new base.
  if(!meta.pending){
   const remote=await pull();if(e!==epoch||!session)return;
   if(!meta.base||remote.revision!==meta.base.revision){if(!adopt(remote))return;}
  }
  if(!meta.pending&&!meta.events?.length&&equal(records,meta.base.records)){await fetchHours(store,meta,e);await flushVault();if(e===epoch)status('☁ Sincronizado');return;}
  if(!meta.pending){
   meta.pending={id:uuid(),expected:meta.base.revision,records:canonical(records),events:(meta.events||[]).slice(0,100)};
   if(!save()){meta.pending=null;throw Error('No se pudo conservar la operación');}
  }
  await flushVault();if(e!==epoch||!unlocked)return;
  const p=clone(meta.pending);
  const response=await commitStore(store,p);
  if(e!==epoch||!session)return;
  if(response.applied===true){
   const before=clone(meta);meta.base={revision:Number(response.revision),records:p.records};meta.pending=null;removeSent(meta,p);
   if(!save()){meta=before;throw Error('Confirmación local pendiente');}
   await flushVault();if(e!==epoch)return;
   await fetchHours(store,meta,e);if(e===epoch)status(equal(records,p.records)&&!meta.events?.length?'☁ Sincronizado':'Cambios pendientes');
  }else if(response.applied===false){
   meta.pending=null;
   if(!adopt({revision:Number(response.revision),records:canonical(response.records)})){save();return;}
   status('Cambios combinados; sincronización pendiente');
  }else throw Error('Respuesta inesperada');
 }catch(err){if(e===epoch){if(err.code===401||err.code===400||err.code===403){session=null;sessionUntil=0;evidence.hidden=true;status('Acceso a nube pendiente · datos locales conservados');if(err.code!==401){refreshToken=null;syncButton.textContent='Renovar acceso';}}else status('Sin conexión o sincronización pendiente · datos locales conservados');}}
 finally{if(e===epoch){busy=false;paintStores();if(requestedStore){const id=requestedStore;requestedStore=null;chooseStore(id);}else if(unlocked&&!locking&&!switching)syncOther();}}
}

// Shared private evidence panel (file chooser is native on Android).
const evidence=element('section');evidence.className='card';evidence.hidden=true;
const eh=element('h2','Evidencias privadas'),desc=element('p','Fotografías y PDF · máximo 10 MB por archivo');desc.className='muted';
const file=element('input'),upload=element('button','Subir evidencia'),refreshFiles=element('button','Actualizar archivos'),fileList=element('div');
file.type='file';file.accept='image/jpeg,image/png,image/webp,application/pdf';file.hidden=native;upload.type=refreshFiles.type='button';upload.className='full primary';refreshFiles.className='full';evidence.append(eh,desc,file,upload,refreshFiles,fileList);$('history').append(evidence);
const validMime=['image/jpeg','image/png','image/webp','application/pdf'];
function safeName(name){return String(name).replace(/[^a-zA-Z0-9_.-]/g,'_').slice(-100)||'archivo';}
function validKey(name){return /^[a-f0-9-]{36}-[a-zA-Z0-9_.-]{1,100}$/.test(name);}
function evidenceStatus(s){status(s);notify(s);}
async function listFiles(){
 if(!session)return;const e=epoch;
 try{
  const rows=await request('/storage/v1/object/list/sicorp-evidence','POST',{prefix:owner,limit:100,offset:0,sortBy:{column:'created_at',order:'desc'}});
  if(e!==epoch||!session)return;fileList.replaceChildren();
  for(const x of rows){if(!x.id||!validKey(x.name))continue;const b=element('button',x.name.slice(37));b.type='button';b.className='historybtn';b.onclick=()=>downloadEvidence(x.name,x.metadata?.mimetype);fileList.append(b);}
  if(!fileList.children.length)fileList.append(element('p','Sin evidencias.'));
 }catch(e){fileList.textContent='No se pudieron consultar las evidencias.';}
}
async function downloadEvidence(name,mime){
 if(!session||!validKey(name))return;
 if(native){Native.cloudEvidenceDownload(owner,session.access_token,name,validMime.includes(mime)?mime:'application/octet-stream');return;}
 const e=epoch;try{const r=await fetch(cfg.url+'/storage/v1/object/authenticated/sicorp-evidence/'+owner+'/'+encodeURIComponent(name),{headers:{apikey:cfg.publishableKey,Authorization:'Bearer '+session.access_token},cache:'no-store',credentials:'omit'});if(!r.ok)throw Error();const blob=await r.blob();if(e!==epoch||!session)return;const link=element('a'),url=URL.createObjectURL(blob);link.href=url;link.download=name.slice(37);link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch{if(e===epoch)evidenceStatus('No se pudo descargar la evidencia.');}
}
upload.onclick=async()=>{
 if(!session||readOnly)return;
 if(native){Native.cloudEvidenceUpload(owner,session.access_token);return;}
 const f=file.files[0];if(!f)return;if(!validMime.includes(f.type)||f.size>10485760){evidenceStatus('Formato inválido o mayor a 10 MB.');return;}
 const e=epoch;upload.disabled=true;
 try{const name=uuid()+'-'+safeName(f.name);const r=await fetch(cfg.url+'/storage/v1/object/sicorp-evidence/'+owner+'/'+encodeURIComponent(name),{method:'POST',headers:{apikey:cfg.publishableKey,Authorization:'Bearer '+session.access_token,'Content-Type':f.type,'x-upsert':'false'},body:f,credentials:'omit',cache:'no-store'});if(!r.ok)throw Error();if(e===epoch&&session){file.value='';evidenceStatus('Evidencia guardada');await listFiles();}}catch{if(e===epoch)evidenceStatus('No se confirmó la subida.');}finally{upload.disabled=false;}
};
refreshFiles.onclick=listFiles;
window.sicorpEvidenceResult=(ok,message)=>{if(session){evidenceStatus(message);if(ok)listFiles();}};

persist=function(event){
 if(readOnly){rollbackLocal();notify('Cuenta invitada: solo lectura.');return false;}
 if(!unlocked||locking||switching||(idleDeadline&&idleNow()>=idleDeadline)){checkIdle();rollbackLocal();notify('Inicia sesión para guardar.');return false;}
 const previous=clone(meta);if(event&&event.kind==='registration'){const item={id:uuid(),sale_date:day,registered_at:new Date().toISOString(),units:event.units,...(registrationItems(event.items,event.units)?{items:registrationItems(event.items,event.units)}:{})};meta.events=[...(meta.events||[]),item];meta.eventLog=mergeEvents(meta.eventLog||[],[item]);}
 if(!save()){meta=previous;rollbackLocal();notify('No se pudo guardar el historial.');return false;}
 if(native){status('Guardado localmente · sincronización pendiente');setTimeout(sync,0);}
 else {status('Guardando copia local cifrada…');flushVault().then(()=>{if(unlocked){status('Copia local guardada · sincronización pendiente');sync();}}).catch(()=>notify('No se confirmó el guardado local. No cierres esta pestaña.'));}
 return true;
};
form.onsubmit=async ev=>{
 ev.preventDefault();if(enter.disabled)return;enter.disabled=true;msg.textContent='Verificando acceso…';const secret=pass.value,enrollBio=bioSupported&&bioCheck.checked;pass.value='';bioCheck.checked=false;
 let existing,opened=null,online=null,mode,restoreDraft=null,rekey=false;
 try{
  existing=getVault();mode=native?'native':(trust.checked?'local':'session');
 if(existing.raw){try{opened=await unseal(secret,existing.raw);}catch{}}
 try{if(!native&&navigator.onLine===false)throw Error('Sin conexión');online=await commercialLogin(secret);}
 catch(e){if(!opened){if(existing.raw&&!e.code)throw Error('Clave incorrecta para la copia local, o sin conexión. No se ha sobrescrito ningún dato.');throw e;}if(e.code&&e.code<500)throw e;online=null;}
 if(!online&&!opened)throw Error('El primer inicio de sesión requiere internet.');
 if(online&&online.user?.app_metadata?.sicorp_commercial!==true){
  acceptSession(online);if(!readOnly)throw Error('Cuenta no autorizada');
  resetStores();loadStore('deprati');unlocked=true;conflict=false;epoch++;
  login.close();security.hidden=false;idlePreference.hidden=false;resetIdle();render();showStores();syncButton.textContent='Actualizar';logoutButton.textContent='Bloquear sesión';logoutButton.hidden=false;evidence.hidden=false;status('Cuenta invitada · solo lectura');sync();listFiles();return;
 }
 if(!online&&(!opened.data.accountId||opened.data.accountId===opened.data.owner))throw Error('La cuenta invitada requiere conexión. La copia local permanece protegida.');
 if(!native&&(existing.store==='local'||mode==='local')){if(!await acquireBrowserLock())throw Error('Cierra la otra pestaña SICORP para proteger tu copia local.');const latest=getVault();if(latest.raw!==existing.raw)throw Error('La copia local cambió. Vuelve a ingresar.');existing=latest;}
 if(online&&existing.raw&&!opened){
  opened=await askPreviousKey(existing.raw,commercialWorkspace(online));
  if(!opened)throw Error('Cambio de cuenta cancelado; se conserva la copia.');
  rekey=true;
 }
 if(online&&opened&&!rekey&&(opened.data.accountId||opened.data.owner)!==online.user.id&&online.user.app_metadata?.sicorp_commercial===true&&opened.data.owner===commercialWorkspace(online)){
  if(!await askPreviousKey(existing.raw,commercialWorkspace(online),opened))throw Error('Cambio de cuenta cancelado; se conserva la copia.');
  rekey=true;
 }
 if(online)acceptSession(online,opened?.data.owner,rekey?null:opened&&(opened.data.accountId||opened.data.owner));
 else{owner=opened.data.owner;accountId=opened.data.accountId||owner;refreshToken=opened.data.refreshToken;session=null;sessionUntil=0;readOnly=false;}
 resetStores();
 if(native){stores.deprati=readNative();stores.pycca=readNative('pycca');}
 else if(opened){stores.deprati=readStore(opened.data);stores.pycca=readStore(opened.data.pycca);}
 for(const state of Object.values(stores))if(state.meta.owner&&state.meta.owner!==owner)throw Error('El historial local pertenece a otra cuenta.');
 loadStore(opened?.data.draft?.store==='pycca'?'pycca':'deprati');
 if(opened&&!rekey){vaultKey=opened.key;vaultSalt=opened.salt;}
  else{vaultSalt=random(16);vaultKey=await derive(secret,vaultSalt);}
  if(!vaultKey)throw Error('No se pudo proteger la sesión local.');
  restoreDraft=opened?.data.draft||null;savedDraft=null;
  vaultStore=mode;unlocked=true;conflict=false;epoch++;meta.owner=owner;
  if(!save()||!queueVault())throw Error('No se pudo guardar la copia de la cuenta.');
  await flushVault();
  if(!native&&existing.store&&existing.store!==mode)clearVault(existing.store);
  login.close();security.hidden=false;idlePreference.hidden=false;resetIdle();render();if(restoreDraft)window.sicorpRestoreDraft?.(restoreDraft);else showStores();syncButton.textContent='Sincronizar';logoutButton.textContent='Bloquear sesión';logoutButton.hidden=false;evidence.hidden=!session;
  status(session?'Cuenta conectada · sincronizando…':'Sin conexión · datos locales protegidos');
  sync();if(session)listFiles();if(rekey&&bioSupported)Native.biometricDisable();if(enrollBio&&unlocked&&!rekey){Native.biometricEnroll(secret);}
 }catch(e){
  stopIdle();savedDraft=null;security.hidden=true;unlocked=false;session=null;sessionUntil=0;refreshToken=null;owner=null;accountId=null;vaultKey=null;vaultSalt=null;vaultStore=null;records={};last={};meta={base:null,pending:null,owner:null};resetStores();freeBrowserLock();render();
  msg.textContent=e?.code===400||e?.code===401?'Clave incorrecta. Comprueba tu contraseña.':e?.code===429?'Demasiados intentos. Intenta nuevamente más tarde.':e?.message?.startsWith('Clave incorrecta')||e?.message?.startsWith('Cierra')||e?.message?.includes('copia')||e?.message?.includes('cuenta')?e.message:'No se pudo acceder. Verifica tu clave e internet. El primer acceso requiere conexión.';
 }finally{enter.disabled=false;}
};
syncButton.onclick=async()=>{if(locking)return;if(!unlocked){showLogin();return;}if(!refreshToken&&!session){await endSession(false);return;}conflict=false;sync();};
logoutButton.onclick=()=>endSession(false);
setInterval(()=>{if(unlocked&&!conflict)sync();},12000);window.addEventListener('online',()=>{if(unlocked)sync();});window.addEventListener('offline',()=>{if(unlocked)status('Sin conexión · guardado local activo');});document.addEventListener('visibilitychange',()=>{if(!document.hidden&&unlocked&&!locking)sync();});


 const hoursPath=id=>'/rest/v1/sicorp_registration_events?select=id,registered_at,sale_date,units,items&store=eq.'+id+'&order=registered_at.desc&limit=250';
 async function commitStore(id,p){const args={p_expected:p.expected,p_records:p.records,p_request:p.id};return p.events?.length?request('/rest/v1/rpc/sicorp_sync_with_events','POST',{...args,p_store:id,p_events:p.events}):request(id==='pycca'?'/rest/v1/rpc/sicorp_pycca_sync_commit':'/rest/v1/rpc/sicorp_sync_commit','POST',args);}
 function removeSent(m,p){const ids=new Set((p.events||[]).map(x=>x.id));m.events=(m.events||[]).filter(x=>!ids.has(x.id));}
 async function fetchHours(id,m,e){
   try{const rows=eventList(await request(hoursPath(id)));if(e!==epoch||!unlocked||m!==meta||id!==store)return;const next=mergeEvents(rows,m.events||[]);
     if(JSON.stringify(next)!==JSON.stringify(m.eventLog||[])){const old=m.eventLog;m.eventLog=next;if(!save())m.eventLog=old;paintAnalytics();}
   }catch{/* Aggregate sales remain available if the optional time feed fails. */}
 }


 // Synchronize the inactive store without replacing the active UI's records.
 const historyPath=id=>'/rest/v1/'+(id==='pycca'?'sicorp_pycca_history':'sicorp_history')+'?select=revision,records';
 async function syncGuest(){
 if(busy||!unlocked||!readOnly||locking||switching)return;
 const e=epoch;busy=true;try{
 if(!await ensureSession(e)||e!==epoch)return;
 const results=await Promise.all(Object.keys(names).map(async id=>{
 const rows=await request(historyPath(id));if(!Array.isArray(rows)||rows.length>1)throw Error('Historial inválido');
 const row=rows[0],data=canonical(row?.records||{}),revision=Number(row?.revision||0);
 let events=[];try{events=eventList(await request(hoursPath(id)));}catch{}
 return [id,{records:data,meta:{base:{revision,records:clone(data)},pending:null,owner,events:[],eventLog:events}}];
 }));
 if(e!==epoch||!unlocked||!readOnly)return;
 for(const [id,s] of results)stores[id]=s;
 loadStore(store);render();status('Cuenta invitada · solo lectura · actualizado');
 }catch{if(e===epoch)status('Cuenta invitada · conexión pendiente');}
 finally{if(e===epoch){busy=false;paintStores();if(requestedStore){const id=requestedStore;requestedStore=null;chooseStore(id);}}}
 }
 async function saveOther(id,s,e){
   if(e!==epoch||!unlocked||locking)return false;
   const prev=stores[id];stores[id]=clone(s);
   if(native){const ok=id==='pycca'?Native.cloudPyccaSave(JSON.stringify(s.records),JSON.stringify(s.meta)):Native.cloudSave(JSON.stringify(s.records),JSON.stringify(s.meta));if(!ok){stores[id]=prev;return false;}}
   else{try{if(!queueVault())throw Error();await flushVault();}catch{if(e===epoch)stores[id]=prev;return false;}}
   return e===epoch&&!locking;
 }
 async function syncOther(){
   if(!unlocked||locking||busy||switching||!session||(!native&&navigator.onLine===false))return;
   const id=store==='deprati'?'pycca':'deprati',e=epoch,s=clone(stores[id]),m=s.meta;busy=true;
   try{
     const alive=()=>e===epoch&&unlocked&&!locking;
     if(!m.pending){const rows=await request(historyPath(id));if(!alive())return;
       if(!Array.isArray(rows)||rows.length>1)throw Error('Historial inválido');
       const remote=rows.length?{revision:Number(rows[0].revision),records:canonical(rows[0].records)}:{revision:0,records:{}};
       if(!Number.isSafeInteger(remote.revision)||remote.revision<0)throw Error('Revisión inválida');
       if(!m.base||m.base.revision!==remote.revision){
         const result=!m.base&&(empty(s.records)||equal(s.records,remote.records))?{records:remote.records,conflicts:[]}:merge(m.base?.records||{},s.records,remote.records,!m.base);
         if(result.conflicts.length){storeWarnings[id]='Revisar conflicto al entrar';return;}
         s.records=result.records;m.base=remote;m.owner=owner;
         if(!await saveOther(id,s,e))return;
       }
       if(!equal(s.records,m.base.records)||m.events?.length){m.pending={id:uuid(),expected:m.base.revision,records:canonical(s.records),events:(m.events||[]).slice(0,100)};if(!await saveOther(id,s,e))return;}
     }
     if(m.pending){const p=clone(m.pending),res=await commitStore(id,p);if(!alive())return;
       if(res.applied===true){m.base={revision:Number(res.revision),records:p.records};m.pending=null;removeSent(m,p);if(!await saveOther(id,s,e))return;}
       else if(res.applied===false){const remote={revision:Number(res.revision),records:canonical(res.records)},result=merge(m.base?.records||{},s.records,remote.records,!m.base);if(result.conflicts.length){storeWarnings[id]='Revisar conflicto al entrar';return;}m.base=remote;m.pending=null;s.records=result.records;if(!await saveOther(id,s,e))return;}
       else throw Error('Respuesta inválida');
     }
     try{const rows=eventList(await request(hoursPath(id)));if(!alive())return;const next=mergeEvents(rows,m.events||[]);if(JSON.stringify(next)!==JSON.stringify(m.eventLog||[])){m.eventLog=next;await saveOther(id,s,e);}}catch{}
     if(alive())storeWarnings[id]='';
   }catch{if(e===epoch)storeWarnings[id]='Nube pendiente; copia local conservada';}
   finally{if(e===epoch){busy=false;paintStores();if(requestedStore){const wanted=requestedStore;requestedStore=null;chooseStore(wanted);}}}
 }

const storeDialog=element('dialog'),storeCards=element('div'),storeMessage=element('p');
storeDialog.id='sicorp-store-selector';storeMessage.className='muted';storeMessage.setAttribute('role','status');const welcomeBrand=element('p','SICORP · GESTIÓN COMERCIAL');welcomeBrand.className='welcome-brand';const welcomeTitle=element('h2','Bienvenido a SICORP');welcomeTitle.id='sicorp-welcome-title';storeDialog.setAttribute('aria-labelledby',welcomeTitle.id);const welcomeSubtitle=element('p','Selecciona una tienda para consultar su rendimiento o registrar ventas.');welcomeSubtitle.className='welcome-subtitle';storeCards.className='welcome-stores';const storeLogout=element('button','Cerrar sesión');storeLogout.id='sicorp-store-logout';storeLogout.type='button';storeLogout.onclick=()=>endSession(false);storeDialog.append(welcomeBrand,welcomeTitle,welcomeSubtitle,storeCards,storeMessage,storeLogout);document.body.append(storeDialog);
storeDialog.addEventListener('cancel',e=>e.preventDefault());
const storeStyle=element('style');storeStyle.textContent='#sicorp-store-selector{width:min(520px,calc(100vw - 28px));background:var(--surface);color:var(--text);border:1px solid var(--line);border-radius:24px;padding:22px}#sicorp-store-selector::backdrop{background:var(--canvas);opacity:1}#sicorp-store-selector button{width:100%;text-align:left;display:grid;gap:6px;padding:16px;margin:10px 0;border:1px solid var(--line);background:var(--soft);color:var(--text);border-radius:16px}#sicorp-store-selector button strong{font-size:20px}#sicorp-store-selector button small{color:var(--muted)}html[data-sicorp-theme] .nav{position:fixed!important;inset:auto 0 0!important;z-index:100;isolation:isolate;transform:translateZ(0);pointer-events:auto}.nav button{touch-action:manipulation;pointer-events:auto;min-height:56px}main{padding-bottom:calc(120px + env(safe-area-inset-bottom,0px))!important}#toast{pointer-events:none}#sicorp-store-stats .store-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}#sicorp-store-stats .store-metric{background:var(--soft);padding:12px;border-radius:12px;min-width:0}#sicorp-store-stats .store-metric strong{font-size:21px;display:block}';storeStyle.textContent+='#sicorp-store-selector{box-sizing:border-box;max-height:90dvh;overflow:auto;padding:24px}#sicorp-store-selector h2{font-size:26px;margin:0 0 8px}#sicorp-store-selector button{background:var(--surface);padding:16px;gap:12px}#sicorp-store-selector button:focus-visible{outline:2px solid currentColor;outline-offset:2px}#sicorp-store-selector .store-card-heading{display:flex;justify-content:space-between;align-items:center;gap:8px}#sicorp-store-selector .store-card-heading span{font-size:12px;color:var(--muted)}#sicorp-store-selector .store-card-metrics{display:grid;grid-template-columns:1fr 1fr;gap:8px}#sicorp-store-selector .store-card-metrics div{padding:10px;background:var(--soft);border-radius:12px}#sicorp-store-selector .store-card-metrics strong,#sicorp-store-selector .store-card-metrics small{display:block}';document.head.append(storeStyle);
const storeButton=element('button');storeButton.id='sicorp-store-nav';storeButton.type='button';storeButton.append(element('b','▣'),document.createTextNode('Tiendas'));document.querySelector('.nav').prepend(storeButton);
const analytics=element('dialog');analytics.id='sicorp-store-stats';analytics.setAttribute('aria-labelledby','sicorp-stats-title');
const analyticsHeader=element('div');analyticsHeader.className='stats-header';const analyticsTitle=element('h2','Estadísticas');analyticsTitle.id='sicorp-stats-title';const closeStats=element('button','Cerrar');closeStats.type='button';closeStats.className='stats-close';closeStats.onclick=()=>analytics.close();analyticsHeader.append(analyticsTitle,closeStats);
const analyticsFilters=element('div');analyticsFilters.className='stats-filters';const periodLabel=element('label','Período');periodLabel.htmlFor='sicorp-stats-period';const periodSelect=element('select');periodSelect.id='sicorp-stats-period';for(const [v,t] of [['month','Este mes'],['7','Últimos 7 días'],['30','Últimos 30 días'],['all','Todo el historial']]){const opt=element('option',t);opt.value=v;periodSelect.append(opt);}periodSelect.onchange=paintAnalytics;analyticsFilters.append(periodLabel,periodSelect);
const analyticsBody=element('div');analyticsBody.className='stats-body';analytics.append(analyticsHeader,analyticsFilters,analyticsBody);document.body.append(analytics);
storeStyle.textContent+='#sicorp-store-selector #sicorp-store-logout{display:block;text-align:center;margin-top:20px;min-height:48px;padding:12px;border-color:var(--line);background:var(--soft);color:var(--text);font-weight:700}';
const statsButton=element('button');statsButton.id='sicorp-stats-nav';statsButton.type='button';statsButton.append(element('b','▥'),document.createTextNode('Estadísticas'));storeButton.after(statsButton);
function showAnalytics(){if(!unlocked||locking||storeDialog.open||$('modal').open)return;paintAnalytics();if(!analytics.open)analytics.showModal();}
statsButton.onclick=showAnalytics;
const statsEntry=element('button','Ver estadísticas de la tienda ›');statsEntry.type='button';statsEntry.id='sicorp-stats-entry';statsEntry.className='full';statsEntry.onclick=showAnalytics;$('catalog').prepend(statsEntry);
storeStyle.textContent+=`
#sicorp-store-selector{width:min(760px,calc(100vw - 24px));padding:clamp(18px,4vw,34px);border-radius:24px;box-shadow:0 20px 70px #0002}
#sicorp-store-selector .welcome-brand{color:var(--accent);font-size:11px;letter-spacing:1.5px;font-weight:800;margin:0 0 14px}
#sicorp-store-selector h2{font-size:clamp(25px,5vw,34px);line-height:1.15;letter-spacing:-.7px}
#sicorp-store-selector .welcome-subtitle{font-size:14px;color:var(--muted);line-height:1.5;margin:10px 0 20px}
#sicorp-store-selector .welcome-stores{display:grid;gap:12px;grid-template-columns:repeat(2,minmax(0,1fr))}
#sicorp-store-selector button{margin:0;border:1px solid var(--line);padding:16px;border-radius:18px;gap:12px;transition:border-color .15s;background:var(--surface)}
#sicorp-store-selector button:hover,#sicorp-store-selector button:focus-visible{border-color:var(--accent)}
#sicorp-store-selector .store-card-heading strong{font-size:17px;line-height:1.25}
#sicorp-store-selector .store-card-heading span{font-size:12px;white-space:nowrap}
#sicorp-store-selector .store-card-metrics strong{font-size:26px;line-height:1.15;font-variant-numeric:tabular-nums}
#sicorp-store-selector .store-card-metrics small{font-size:11px;line-height:1.3;margin-top:4px}
#sicorp-store-selector .store-comparison{font-size:13px;font-weight:700;line-height:1.4}
#sicorp-store-selector .store-cta{display:block;background:var(--selected);color:var(--accent);text-align:center;padding:11px;border-radius:10px;font-weight:750;font-size:14px}
#sicorp-store-selector .store-foot{font-size:11px;color:var(--muted);line-height:1.35}
#sicorp-store-selector .trend-up{color:var(--accent)}#sicorp-store-selector .trend-down{color:var(--text)}
#sicorp-stats-entry{margin:0 0 12px;padding:13px;text-align:left;background:var(--selected);color:var(--accent);border:1px solid var(--line);border-radius:14px;font-weight:750}
#sicorp-store-stats{box-sizing:border-box;width:min(900px,calc(100vw - 20px));max-height:94dvh;background:var(--canvas);color:var(--text);border:1px solid var(--line);border-radius:20px;padding:clamp(14px,3vw,26px);overflow:auto}
#sicorp-store-stats::backdrop{background:var(--canvas);opacity:.92}
#sicorp-store-stats .stats-header{display:flex;gap:12px;align-items:center;justify-content:space-between;margin-bottom:12px}
#sicorp-store-stats .stats-header h2{margin:0;font-size:24px}
#sicorp-store-stats .stats-close,#sicorp-store-stats select{background:var(--surface);color:var(--text);border:1px solid var(--line);border-radius:10px;padding:9px 12px}
#sicorp-store-stats .stats-filters{display:flex;align-items:center;gap:12px;margin-bottom:12px;color:var(--muted);font-size:13px}
#sicorp-store-stats .stats-body{display:grid;gap:14px}
#sicorp-store-stats .stats-panel{background:var(--surface);border:1px solid var(--line);border-radius:16px;padding:14px;min-width:0}
#sicorp-store-stats h3{font-size:16px;margin:0 0 10px}
#sicorp-store-stats .stats-summary{margin:0;color:var(--muted);font-size:13px}
#sicorp-store-stats .store-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
#sicorp-store-stats .store-metric small{font-size:12px;color:var(--muted)}
#sicorp-store-stats .stats-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 10px;margin:9px 0;font-size:13px;align-items:center}
#sicorp-store-stats .stats-row span{overflow-wrap:anywhere}
#sicorp-store-stats .stats-row strong{font-variant-numeric:tabular-nums}
#sicorp-store-stats .stats-track{grid-column:1/-1;height:7px;background:var(--soft);border-radius:7px;overflow:hidden}
#sicorp-store-stats .stats-track i{display:block;background:var(--accent);height:100%;border-radius:7px}
#sicorp-store-stats .stats-pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
#sicorp-store-stats .stats-note{font-size:12px;line-height:1.5;color:var(--muted);margin:4px 0}
@media(max-width:590px){#sicorp-store-selector .welcome-stores,#sicorp-store-stats .stats-pair{grid-template-columns:1fr}.nav button{font-size:10px}.nav b{max-width:100%}}
`;
 if(bioSupported){const box=element('section');box.className='card';box.append(element('h2','Acceso biométrico'),element('p','La huella o biometría permanece en Android. Puedes desactivar este acceso y volver a usar tu clave.'));
  const remove=element('button','Desactivar biometría en este dispositivo');remove.type='button';remove.className='full';remove.onclick=()=>{if(unlocked&&confirm('¿Desactivar el acceso biométrico de este dispositivo?')){Native.biometricDisable();notify('Acceso biométrico desactivado.');}};box.append(remove);$('history').append(box);
 }
function ecuadorDate(value=new Date()){
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Guayaquil',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(value).map(x=>[x.type,x.value]));
 return p.year+'-'+p.month+'-'+p.day;
}
function shiftDate(date,n){const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
const totalUnits=rows=>(rows||[]).reduce((n,x)=>n+x.q,0);
function statsFor(data){
 const date=ecuadorDate(),yesterday=shiftDate(date,-1),month=date.slice(0,7);
 const entries=Object.entries(data).filter(([d])=>d.startsWith(month)&&d<=date);
 return {today:totalUnits(data[date]),yesterday:totalUnits(data[yesterday]),month:entries.reduce((n,[,rs])=>n+totalUnits(rs),0)};
}
function comparison(s){const d=s.today-s.yesterday;if(s.yesterday===0)return s.today===0?'Sin ventas hoy ni ayer':'+'+s.today+' unidades frente a ayer';return (d>0?'+':d<0?'−':'')+Math.abs(d)+' unidades · '+(d>0?'+':d<0?'−':'')+Math.abs(Math.round(d/s.yesterday*100))+'% vs. ayer';}
function stylo(t){return store==='pycca'?String(t).replace(/deconova/gi,'STYLO'):String(t);}
function relabel(root){if(store!=='pycca'||!root)return;const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n;while(n=w.nextNode())if(/deconova/i.test(n.nodeValue))n.nodeValue=stylo(n.nodeValue);}
function paintAnalytics(){
 if(!unlocked){analyticsBody.replaceChildren();return;}
 const today=ecuadorDate(),period=periodSelect.value,first=period==='month'?today.slice(0,7)+'-01':period==='all'?'0000-01-01':shiftDate(today,1-Number(period));
 const rows=Object.entries(records).filter(([d])=>d>=first&&d<=today).sort(([a],[b])=>a.localeCompare(b));
 const totals=rows.map(([d,r])=>[d,totalUnits(r)]),total=totals.reduce((s,[,v])=>s+v,0),active=totals.filter(([,v])=>v>0).length;
 const products=new Map(),categories=new Map(),sizes=new Map(),weekdays=new Map(),byHour=new Map();
 const catalogMap=new Map(catalog.map(p=>[String(p.id),p]));
 const add=(map,key,value)=>map.set(key,(map.get(key)||0)+value);
 const rank=map=>[...map].sort((a,b)=>b[1]-a[1]||String(a[0]).localeCompare(String(b[0]),'es'));
 const wd=['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];
 for(const [d,items] of rows){add(weekdays,wd[new Date(d+'T12:00:00Z').getUTCDay()],totalUnits(items));for(const x of items){const p=catalogMap.get(String(x.id));add(products,p?stylo(p.name):'Referencia '+x.id,x.q);add(categories,p?.cat||'Sin categoría',x.q);add(sizes,p?.variants?.[x.v]?.size||'Sin medida',x.q);}}
 const log=(meta.eventLog||[]).filter(x=>{const d=ecuadorDate(new Date(x.registered_at));return d>=first&&d<=today;});
 const hourFmt=new Intl.DateTimeFormat('en-GB',{timeZone:'America/Guayaquil',hour:'2-digit',hourCycle:'h23'});for(const x of log)add(byHour,hourFmt.format(new Date(x.registered_at))+':00',x.units);
 const panel=(title,items,note)=>{const section=element('section');section.className='stats-panel';section.append(element('h3',title));const max=Math.max(1,...items.map(x=>x[1]));if(!items.length)section.append(element('p','Sin datos en este período.'));for(const [label,value] of items){const row=element('div');row.className='stats-row';row.append(element('span',label),element('strong',String(value)));const track=element('div');track.className='stats-track';const bar=element('i');bar.style.width=Math.max(0,Math.min(100,value/max*100))+'%';track.append(bar);row.append(track);section.append(row);}if(note){const p=element('p',note);p.className='stats-note';section.append(p);}return section;};
 const summary=element('p',names[store]+' · '+(period==='all'?'Todo el historial':fmtDay(first)+' al '+fmtDay(today)));summary.className='stats-summary';
 const metrics=element('section');metrics.className='stats-panel';metrics.append(element('h3','Indicadores comerciales'));const grid=element('div');grid.className='store-grid';
 const best=rank(new Map(totals))[0];
 for(const [v,l] of [[total,'Unidades vendidas'],[active,'Días con ventas'],[active?(total/active).toFixed(1):'0','Unidades / día con ventas'],[best&&best[1]>0?best[1]:0,'Mayor venta diaria']]){const item=element('div');item.className='store-metric';item.append(element('strong',String(v)),element('small',l));grid.append(item);}
 metrics.append(grid);const trend=element('p',comparison(statsFor(records)));trend.className='stats-note';metrics.append(trend);
 let timeline=[];if(period==='all'){const months=new Map();for(const [d,v] of totals)add(months,d.slice(0,7),v);timeline=[...months].slice(-24).map(([d,v])=>[d,v]);}else{const daily=new Map(totals);for(let d=first;d<=today;d=shiftDate(d,1))timeline.push([d.slice(8)+'/'+d.slice(5,7),daily.get(d)||0]);}
 const pair=element('div');pair.className='stats-pair';pair.append(panel('Categorías',rank(categories).slice(0,12)),panel('Medidas',rank(sizes).slice(0,12)));
 const pair2=element('div');pair2.className='stats-pair';pair2.append(panel('Días de la semana',rank(weekdays)),panel('Horas de registro', [...byHour].sort(([a],[b])=>a.localeCompare(b)), 'Unidades registradas por hora de Ecuador. Solo eventos disponibles (hasta 250 recientes), no horas de venta históricas. Las correcciones no se contabilizan como registros nuevos.'));
 const logNote=element('p','Estadísticas de unidades, no de facturación ni margen. Los datos se actualizan con la sincronización de la tienda.');logNote.className='stats-note';
 const analyst=element('section');analyst.className='stats-panel sicorp-insight';if(meta.base||!empty(records))paintGuestInsight(statsFor(records),analyst);else analyst.hidden=true;
 analyticsBody.replaceChildren(analyst,summary,metrics,panel(period==='all'?'Evolución mensual':'Evolución diaria',timeline,period==='all'?'Hasta 24 meses con registros.':''),panel('Productos más vendidos',rank(products).slice(0,10),'Ranking por unidades en el período seleccionado.'),pair,pair2,logNote);
}
function paintStores(){
 if(!unlocked||!storeDialog.open)return;
 storeLogout.disabled=locking;
 storeCards.replaceChildren();
 for(const id of Object.keys(names)){
  const data=id===store?records:stores[id].records,s=statsFor(data),known=(id===store?meta:stores[id].meta).base;
  const btn=element('button');btn.type='button';btn.dataset.store=id;
  const available=!!known||!empty(data);const heading=element('div');heading.className='store-card-heading';heading.append(element('strong',names[id]),element('span','Tienda'));btn.append(heading);
  const metrics=element('div');metrics.className='store-card-metrics';for(const [value,label] of [[s.today,'Unidades hoy'],[s.month,'Este mes']]){const metric=element('div');metric.append(element('strong',available?String(value):'…'),element('small',label));metrics.append(metric);}
  const compare=element('span',available?comparison(s):'Consultando rendimiento…');compare.className='store-comparison '+(s.today>s.yesterday?'trend-up':s.today<s.yesterday?'trend-down':'');
  const foot=element('small',storeWarnings[id]||(known?'Datos disponibles · sincronización automática':'Nube por verificar'));foot.className='store-foot';const action=element('span',readOnly?'Ver resultados y avances ›':'Ingresar a la tienda ›');action.className='store-cta';btn.append(metrics,compare,foot,action);
  btn.disabled=switching;btn.onclick=()=>chooseStore(id);storeCards.append(btn);
 }
}
function showStores(){if(!unlocked||locking||$('modal').open)return;if(analytics.open)analytics.close();storeMessage.textContent='';if(!storeDialog.open)storeDialog.showModal();paintStores();}
storeButton.onclick=showStores;
async function chooseStore(id){
 if(!unlocked||locking||switching||!own(names,id))return;
 if(id===store){requestedStore=null;page('catalog');storeDialog.close();return;}
 if(busy){requestedStore=id;storeMessage.textContent='Abriendo '+names[id]+' al terminar la sincronización…';return;}
 switching=true;const e=epoch;paintStores();
 try{await flushVault();if(!unlocked||locking||e!==epoch)return;
  capture();loadStore(id);conflict=false;storeWarnings[id]='';day=localDay();brand='TODAS';cat='Todas';$('search').value='';$('restoretext').value='';page('catalog');storeDialog.close();
 }catch{storeMessage.textContent='No se confirmó la copia local. No se cambió de tienda.';}
 finally{switching=false;paintStores();if(unlocked&&!locking&&e===epoch)sync();}
}

/* Shared sale date controls and quantity-preserving corrections. */
function validSaleDate(value){return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&value>='1900-01-01'&&value<=ecuadorDate()&&Number.isFinite(Date.parse(value+'T12:00:00Z'))&&new Date(value+'T12:00:00Z').toISOString().slice(0,10)===value;}
window.sicorpSaleToday=ecuadorDate;
window.sicorpValidSaleDate=validSaleDate;
const dateControls=[];
function setSaleDate(value){if(!unlocked||locking||switching||$('modal').open||!validSaleDate(value)){refreshDateControls();return;}day=value;render();}
function makeDateControls(section,kind){
 const box=element('section');box.className='sicorp-sale-date';box.id='sicorp-date-'+kind;
 const heading=element('div');heading.className='sale-date-heading';const label=element('label','Fecha de venta');const input=element('input');input.type='date';input.id='sicorp-sale-date-'+kind;input.min='1900-01-01';label.htmlFor=input.id;heading.append(label,input);
 const shortcuts=element('div');shortcuts.className='sale-date-shortcuts';const todayBtn=element('button','Hoy'),yesterdayBtn=element('button','Ayer');todayBtn.type=yesterdayBtn.type='button';todayBtn.onclick=()=>setSaleDate(ecuadorDate());yesterdayBtn.onclick=()=>setSaleDate(shiftDate(ecuadorDate(),-1));shortcuts.append(todayBtn,yesterdayBtn);
 const action=element('button',kind==='catalog'?'Ver / corregir ventas ›':'Cambiar fecha de unidades');action.type='button';action.className='sale-date-action';action.onclick=()=>{if(!unlocked||locking)return;if(kind==='catalog'){page('sales');render();}else showMove();};shortcuts.append(action);
 const note=element('p');note.className='sale-date-note';input.onchange=()=>setSaleDate(input.value);
 box.append(heading,shortcuts,note);section.prepend(box);dateControls.push({input,todayBtn,yesterdayBtn,action,note,kind});
}
function refreshDateControls(){const today=ecuadorDate();for(const x of dateControls){x.input.max=today;x.input.value=day;x.todayBtn.setAttribute('aria-pressed',String(day===today));x.yesterdayBtn.setAttribute('aria-pressed',String(day===shiftDate(today,-1)));x.note.textContent=readOnly?'Consultando ventas del '+fmtDay(day)+'.':day===today?'Registrando o consultando ventas de hoy.':'Fecha seleccionada: '+fmtDay(day)+' · las ventas se guardan en ese día.';x.note.classList.toggle('past',day!==today);x.action.disabled=x.kind==='sales'&&(readOnly||!(records[day]||[]).length);if(x.kind==='catalog')x.action.textContent=readOnly?'Ver ventas ›':'Ver / corregir ventas ›';}}
const moveDialog=element('dialog');moveDialog.id='sicorp-move-sale';const moveTitle=element('h2','Corregir fecha de venta');moveTitle.id='sicorp-move-title';moveDialog.setAttribute('aria-labelledby',moveTitle.id);
const moveFrom=element('p'),moveProduct=element('select'),moveTo=element('input'),moveQty=element('input'),moveInfo=element('p'),moveConfirm=element('button','Trasladar unidades'),moveCancel=element('button','Cancelar');
moveFrom.className='sale-date-note';moveInfo.setAttribute('role','status');moveInfo.className='sale-date-note';moveTo.type='date';moveTo.min='1900-01-01';moveQty.type='number';moveQty.inputMode='numeric';moveQty.min='1';moveQty.step='1';
moveConfirm.type=moveCancel.type='button';moveConfirm.className='full primary';moveCancel.className='full';
let moveOrigin=null;
function moveField(title,node,id){const wrap=element('div');wrap.className='move-field';const label=element('label',title);node.id=id;label.htmlFor=id;wrap.append(label,node);return wrap;}
moveDialog.append(moveTitle,moveFrom,moveField('Producto y medida',moveProduct,'sicorp-move-product'),moveField('Cantidad a trasladar',moveQty,'sicorp-move-qty'),moveField('Fecha correcta',moveTo,'sicorp-move-to'),moveInfo,moveConfirm,moveCancel);document.body.append(moveDialog);
function selectedMove(){return moveOrigin?.rows[Number(moveProduct.value)];}
function refreshMove(resetQty=false){const row=selectedMove();if(!row){moveConfirm.disabled=true;return;}moveQty.max=String(row.q);if(resetQty)moveQty.value=String(row.q);const q=Number(moveQty.value);const valid=Number.isSafeInteger(q)&&q>=1&&q<=row.q&&validSaleDate(moveTo.value)&&moveTo.value!==moveOrigin.date;moveConfirm.disabled=!valid;moveInfo.textContent=valid?'Se restarán '+q+' unidades de '+fmtDay(moveOrigin.date)+' y se sumarán a '+fmtDay(moveTo.value)+'. El total de la tienda no cambia.':'Selecciona otra fecha válida y una cantidad entre 1 y '+row.q+'.';}
function showMove(){if(readOnly||!unlocked||locking||switching||!validSaleDate(day)||!(records[day]||[]).length)return;moveOrigin={store,date:day,rows:clone(records[day])};moveFrom.textContent=names[store]+' · fecha original: '+fmtDay(day);moveProduct.replaceChildren();moveOrigin.rows.forEach((x,i)=>{const p=catalog.find(p=>String(p.id)===String(x.id));const v=p?.variants?.[x.v];const opt=element('option',stylo(p?.name||'Referencia '+x.id)+' · '+[v?.size,v?.height].filter(Boolean).join(' / ')+' · '+x.q+' und.');opt.value=String(i);moveProduct.append(opt);});moveTo.max=ecuadorDate();moveTo.value=day===ecuadorDate()?shiftDate(day,-1):ecuadorDate();refreshMove(true);moveDialog.showModal();}
moveProduct.onchange=()=>refreshMove(true);moveTo.onchange=()=>refreshMove();moveQty.oninput=()=>refreshMove();moveCancel.onclick=()=>moveDialog.close();
moveDialog.addEventListener('close',()=>{moveOrigin=null;moveProduct.replaceChildren();});
moveConfirm.onclick=()=>{
 if(readOnly||!unlocked||locking||switching||!moveOrigin||store!==moveOrigin.store)return;
 const row=selectedMove(),from=moveOrigin.date,to=moveTo.value,q=Number(moveQty.value);if(!row||!validSaleDate(from)||!validSaleDate(to)||from===to||!Number.isSafeInteger(q)||q<1||q>row.q)return;
 const match=x=>String(x.id)===String(row.id)&&x.v===row.v;const current=(records[from]||[]).find(match);
 if(!current||current.q!==row.q){moveInfo.textContent='La cantidad cambió durante la sincronización. Cierra y vuelve a abrir para corregirla.';moveConfirm.disabled=true;return;}
 const dest=(records[to]||[]).find(match);if(dest&&!Number.isSafeInteger(dest.q+q)){moveInfo.textContent='Cantidad fuera de rango.';return;}
 const previous=clone(records),next=clone(records);const source=next[from].find(match);source.q-=q;next[from]=next[from].filter(x=>x.q>0);if(!next[from].length)delete next[from];next[to]??=[];const target=next[to].find(match);if(target)target.q+=q;else next[to].push({id:row.id,v:row.v,q});
 moveConfirm.disabled=true;records=next;if(!persist()){records=previous;render();moveInfo.textContent='No se pudo guardar la corrección.';refreshMove();return;}
 day=to;moveDialog.close();render();notify('Fecha corregida: '+q+' unidades trasladadas al '+fmtDay(to)+'.');
};
makeDateControls($('catalog'),'catalog');makeDateControls($('sales'),'sales');
storeStyle.textContent+=`
.sicorp-sale-date{padding:13px;margin:0 0 12px;background:var(--surface);color:var(--text);border:1px solid var(--line);border-radius:14px}
.sale-date-heading{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.sale-date-heading label{font-weight:750;font-size:14px}.sale-date-heading input,#sicorp-move-sale input,#sicorp-move-sale select{background:var(--soft);color:var(--text);border:1px solid var(--line);border-radius:10px;padding:10px;min-width:0;max-width:100%;font:inherit;box-sizing:border-box}
.sale-date-shortcuts{display:flex;gap:7px;flex-wrap:wrap;margin-top:9px}.sale-date-shortcuts button{background:var(--soft);color:var(--text);border:1px solid var(--line);border-radius:9px;padding:8px 11px;font-size:12px;min-height:38px}.sale-date-shortcuts button[aria-pressed=true],.sale-date-shortcuts .sale-date-action{background:var(--selected);color:var(--accent);font-weight:700}.sale-date-shortcuts .sale-date-action{margin-left:auto}.sale-date-shortcuts button:disabled{opacity:.45}.sale-date-note{color:var(--muted);font-size:12px;line-height:1.4;margin:8px 0 0}.sale-date-note.past{color:var(--accent);font-weight:700}
#sicorp-move-sale{box-sizing:border-box;width:min(460px,calc(100vw - 24px));max-height:90dvh;overflow:auto;background:var(--surface);color:var(--text);border:1px solid var(--line);border-radius:18px;padding:20px}#sicorp-move-sale::backdrop{background:#0008}#sicorp-move-sale h2{margin:0 0 8px;font-size:21px}#sicorp-move-sale .move-field{display:grid;gap:5px;margin-top:13px}#sicorp-move-sale .move-field label{font-size:13px;font-weight:700}#sicorp-move-sale .full{margin-top:10px}#sicorp-move-sale .full:disabled{opacity:.45}
`;
const previousReport=report;report=function(rows,mode=reportMode){return stylo(previousReport(rows,mode).replace(/^\*DEPRATI ROTONDA\*/,'*'+names[store]+'*'));};
const previousCatalog=renderCatalog;renderCatalog=function(){const search=$('search'),original=search.value;if(store==='pycca')search.value=original.replace(/stylo/gi,'deconova');try{previousCatalog();}finally{search.value=original;}for(const node of [$('brands'),$('grid'),$('sicorp-frequent')])relabel(node);};
$('search').oninput=renderCatalog;
const previousChange=change;change=function(...args){if(readOnly){notify('Cuenta invitada: solo lectura.');return;}return previousChange(...args);};
const previousSales=renderSales;renderSales=function(){previousSales();relabel($('stats'));relabel($('salelist'));if(readOnly)for(const b of $('salelist').querySelectorAll('[data-change]'))b.remove();};
document.addEventListener('click',ev=>{if(!readOnly)return;const target=ev.target.closest?.('button,input');if(target?.matches('[data-change],#add,#clear,#restore,#minus,#plus,.batch-stepper button,.batch-stepper input,#sicorp-modal-sale-date,#sicorp-move-confirm')){ev.preventDefault();ev.stopImmediatePropagation();}},true);
const previousVariant=updateVariant;updateVariant=function(){previousVariant();relabel($('modal'));};
const previousOpen=open;open=function(p){previousOpen(p);if($('modal').open){relabel($('modal'));if(readOnly){$('add').disabled=true;for(const n of $('modal').querySelectorAll('.batch-stepper button,.batch-stepper input,#minus,#plus,#sicorp-modal-sale-date'))n.disabled=true;}}};
/* Guest landing: commercial results instead of a disabled sales form. */
const guestResults=element('section');guestResults.id='sicorp-guest-results';guestResults.hidden=true;
const guestTitle=element('h2','Resultados y avances');
const guestIntro=element('p','Consulta el rendimiento comercial de esta tienda.');guestIntro.className='muted';
const guestSummary=element('div');guestSummary.className='guest-summary';
 const guestInsight=element('section');guestInsight.id='sicorp-guest-insight';guestInsight.className='stats-panel sicorp-insight';
 const personalInsight=element('section');personalInsight.id='sicorp-personal-insight';personalInsight.className='card sicorp-insight';personalInsight.hidden=true;$('catalog').prepend(personalInsight);
function commercialInsight(s,data,events,now=new Date()){
 const today=ecuadorDate(now), yesterday=shiftDate(today,-1);
 const unit=n=>n+' '+(n===1?'unidad':'unidades');
 const hour=new Intl.DateTimeFormat('en-GB',{timeZone:'America/Guayaquil',hour:'2-digit',hourCycle:'h23'}).format(now);
 const h=Number(hour);let tone='neutral',headline='',detail='',question='';
 if(s.today===0){
  tone=h>=15&&h<19?'attention':'neutral';
  headline=h<10?'El día comercial está por comenzar':h>=19?'Hoy no hay ventas registradas':'Todavía no hay ventas registradas hoy';
  detail=s.yesterday>0?'Ayer se registraron '+unit(s.yesterday)+'. Hoy aún no hay unidades en el sistema.':'Tampoco hay unidades registradas ayer. La ausencia de registros no demuestra que no haya ventas.';
  question=h<10?'¿Qué referencias podrían tener mayor demanda hoy?':'¿Hay ventas pendientes de registrar o alguna dificultad con el inventario, la demanda o las promociones? Los datos no permiten determinar la causa.';
 }else if(s.today>s.yesterday){
  tone='positive';headline=s.yesterday===0?'El día ya tiene movimiento':'Buen avance frente a ayer';
  detail='Hoy van '+unit(s.today)+(s.yesterday>0?', '+unit(s.today-s.yesterday)+' más que ayer.':'; ayer no hubo unidades registradas.');
  question='¿Qué productos o condiciones comerciales están contribuyendo al resultado?';
 }else if(s.today===s.yesterday){
  headline='El resultado de hoy iguala al de ayer';detail='Ambos días tienen '+unit(s.today)+' registradas.';question='¿Hay oportunidades para superar ese resultado?';
 }else{
  tone=h>=15?'attention':'neutral';headline='Hoy todavía está por debajo de ayer';
  detail='Se han registrado '+unit(s.today)+' frente a '+unit(s.yesterday)+' de ayer. Faltan '+unit(s.yesterday-s.today)+' para igualar su total.';
  question='¿Quedan oportunidades comerciales o registros pendientes? Se compara con el total de ayer, no con la misma hora.';
 }
 const last=(events||[]).filter(e=>Number.isFinite(Date.parse(e.registered_at))&&Date.parse(e.registered_at)<=now.getTime()).slice().sort((a,b)=>b.registered_at.localeCompare(a.registered_at))[0];
 let recent='No hay una hora de registro disponible. No se puede calcular el intervalo.';
 if(last){
  const date=new Date(last.registered_at),mins=Math.floor((now-date)/60000);
  const elapsed=mins<1?'hace menos de un minuto':mins<60?'hace '+mins+' min':mins<1440?'hace '+Math.floor(mins/60)+' h '+(mins%60)+' min':'hace '+Math.floor(mins/1440)+' día(s)';
  const time=new Intl.DateTimeFormat('es-EC',{timeZone:'America/Guayaquil',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(date);
  recent='Último registro disponible: '+(ecuadorDate(date)===today?'hoy':ecuadorDate(date)===yesterday?'ayer':fmtDay(ecuadorDate(date)))+' a las '+time+', '+unit(last.units)+' ('+elapsed+').';
 }
 const rank=new Map();for(const item of data[today]||[]){const p=catalog.find(x=>String(x.id)===String(item.id));if(p){const name=stylo(p.name);rank.set(name,(rank.get(name)||0)+item.q);}}
 const top=[...rank].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'es'))[0];
 return {tone,headline,detail,question,recent,leader:top?'Referencia destacada de hoy: '+top[0]+' ('+unit(top[1])+').':''};
}
function paintGuestInsight(s,target=guestInsight){
 const insight=commercialInsight(s,records,meta.eventLog||[]);
 target.dataset.tone=insight.tone;
 const label=element('p','ANALISTA COMERCIAL');label.className='insight-kicker';
 const heading=element('h3',insight.headline),body=element('p',insight.detail),recent=element('p',insight.recent),question=element('p',insight.question);
 recent.className='insight-recent';question.className='insight-question';
 const note=element('p','Análisis automático basado en los registros disponibles; no conoce las causas de las variaciones.');note.className='stats-note';
 target.replaceChildren(label,heading,body,recent);
 if(insight.leader)target.append(element('p',insight.leader));
 target.append(question,note);
}
 const guestRecent=element('section');guestRecent.id='sicorp-guest-recent';guestRecent.className='stats-panel';
 const recentFormat=new Intl.DateTimeFormat('es-EC',{timeZone:'America/Guayaquil',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 function paintGuestRecent(){
  guestRecent.replaceChildren(element('h3','Últimas ventas agregadas'));
  const description=element('p','Hora de registro · Ecuador (UTC-5)');description.className='stats-note';guestRecent.append(description);
  const rows=(meta.eventLog||[]).slice().sort((a,b)=>b.registered_at.localeCompare(a.registered_at)).slice(0,5);
  if(!rows.length){guestRecent.append(element('p','No hay registros recientes disponibles.'));return;}
  for(const event of rows){
   const row=element('div');row.className='recent-sale';
   const date=new Date(event.registered_at),stamp=element('div');stamp.className='recent-time';
   stamp.append(element('strong',recentFormat.format(date)),element('small',fmtDay(ecuadorDate(date))));
   const detail=element('div');detail.className='recent-detail';
   for(const item of event.items||[]){
    const p=catalog.find(x=>String(x.id)===item.id),v=p?.variants[item.v];
    if(p&&v){const name=store==='pycca'?p.name.replace(/deconova/ig,'Stylo'):p.name;detail.append(element('strong',item.q+' × '+name+(v.size?' · '+v.size:'')));}
   }
   if(!detail.children.length)detail.append(element('strong',event.units+' unidad'+(event.units===1?' registrada':'es registradas')),element('small','Detalle del producto no disponible'));
   if(ecuadorDate(date)!==event.sale_date)detail.append(element('small','Fecha de venta: '+fmtDay(event.sale_date)));
   row.append(stamp,detail);guestRecent.append(row);
  }
 }

const guestFilter=element('div');guestFilter.className='guest-filter';
const guestPeriod=periodSelect.cloneNode(true);guestPeriod.id='sicorp-guest-period';
const guestLabel=element('label','Período de resultados');guestLabel.htmlFor=guestPeriod.id;
const guestBody=element('div');guestBody.className='stats-body';
const guestDetails=element('button','Consultar ventas por fecha ›');guestDetails.type='button';guestDetails.className='full';guestDetails.onclick=()=>{if(unlocked&&readOnly){page('sales');render();}};
guestFilter.append(guestLabel,guestPeriod);
guestResults.append(guestTitle,guestIntro,guestRecent,guestInsight,guestSummary,guestFilter,guestBody,guestDetails);$('catalog').append(guestResults);
const guestNav=document.querySelector('.nav [data-page="catalog"]'),guestNavIcon=guestNav?.querySelector('b'),personalNavIcon=guestNavIcon?.innerHTML;
const guestNavText=guestNav?.lastChild;
const salesNav=document.querySelector('.nav [data-page="sales"]'),salesNavText=salesNav?.lastChild,personalSalesText=salesNavText?.nodeValue;
function paintGuestResults(){
 guestResults.hidden=!readOnly||!unlocked;
 if(guestNavText?.nodeType===3)guestNavText.nodeValue=readOnly?'Resultados':'Registrar';
 if(guestNavIcon)guestNavIcon.innerHTML=readOnly?'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19V5M4 19h16M8 15l4-4 3 2 5-6"/></svg>':personalNavIcon;
 if(salesNavText?.nodeType===3)salesNavText.nodeValue=readOnly?'Ventas':personalSalesText;
 guestSummary.replaceChildren();guestBody.replaceChildren();guestRecent.replaceChildren();guestInsight.replaceChildren();
 if(!readOnly||!unlocked)return;
 guestPeriod.value=periodSelect.value;
 guestRecent.hidden=guestInsight.hidden=!meta.base;if(meta.base)paintGuestRecent();
 if(!meta.base){guestSummary.append(element('p','Consultando resultados en la nube…'));guestFilter.hidden=true;guestDetails.hidden=true;return;}
 guestFilter.hidden=false;guestDetails.hidden=false;
 const s=statsFor(records);paintGuestInsight(s);
 for(const [v,label] of [[s.today,'Unidades hoy'],[s.yesterday,'Unidades ayer'],[s.month,'Unidades este mes']]){
  const tile=element('div');tile.className='guest-metric';tile.append(element('small',label),element('strong',String(v)));guestSummary.append(tile);
 }
 const trend=element('p',comparison(s));trend.className='guest-trend';guestSummary.append(trend);
 for(const node of analyticsBody.children)if(!node.classList.contains('sicorp-insight'))guestBody.append(node.cloneNode(true));
}
guestPeriod.onchange=()=>{periodSelect.value=guestPeriod.value;paintAnalytics();paintGuestResults();};
periodSelect.onchange=()=>{paintAnalytics();paintGuestResults();};
storeStyle.textContent+=`
 #sicorp-guest-results[hidden]{display:none!important}
 .sicorp-readonly #catalog > :not(#sicorp-guest-results){display:none!important}
 .sicorp-readonly .nav [data-page="history"]{display:none!important}
 #sicorp-guest-results{display:grid;gap:14px}
 #sicorp-guest-results h2{margin:0;font-size:clamp(24px,5vw,32px);letter-spacing:-.5px}
 #sicorp-guest-recent[hidden],.sicorp-insight[hidden]{display:none!important}
 .sicorp-insight{border-inline-start:4px solid var(--accent)}
 .sicorp-insight[data-tone="positive"]{border-inline-start-color:#40866b}
 .sicorp-insight[data-tone="attention"]{border-inline-start-color:#b58a43}
 .sicorp-insight .insight-kicker{margin:0 0 6px;font-size:10px;letter-spacing:1.15px;font-weight:800;color:var(--muted)}
 .sicorp-insight h3{font-size:19px;line-height:1.3;margin:0 0 8px}
 .sicorp-insight p:not(.insight-kicker){font-size:13px;line-height:1.5;margin:8px 0}
 .sicorp-insight .insight-recent{font-variant-numeric:tabular-nums;font-weight:650}
 .sicorp-insight .insight-question{background:var(--soft);padding:10px;border-radius:10px}
 .sicorp-insight .stats-note{font-size:11px!important}
 #sicorp-guest-recent .recent-sale{display:grid;grid-template-columns:92px minmax(0,1fr);gap:12px;padding:12px 0;border-top:1px solid var(--line);align-items:start}
 #sicorp-guest-recent .recent-time strong{font-size:19px;font-variant-numeric:tabular-nums}
 #sicorp-guest-recent .recent-time small,#sicorp-guest-recent .recent-detail small{display:block;font-size:12px;color:var(--muted);margin-top:3px}
 #sicorp-guest-recent .recent-detail strong{display:block;font-size:14px;overflow-wrap:anywhere}
 #sicorp-guest-results .guest-summary{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
 #sicorp-guest-results .guest-metric{background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:12px;min-width:0}
 #sicorp-guest-results .guest-metric small{display:block;font-size:12px;color:var(--muted)}
 #sicorp-guest-results .guest-metric strong{display:block;font-size:28px;margin-top:5px;font-variant-numeric:tabular-nums}
 #sicorp-guest-results .guest-trend{grid-column:1/-1;margin:0;padding:10px 12px;background:var(--soft);border-radius:12px;font-weight:700;color:var(--text)}
 #sicorp-guest-results .guest-filter{display:flex;align-items:center;justify-content:space-between;gap:8px;color:var(--muted)}
 #sicorp-guest-results select{background:var(--surface);color:var(--text);border:1px solid var(--line);border-radius:10px;padding:10px;max-width:60%}
 #sicorp-guest-results .store-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
 #sicorp-guest-results .store-metric{background:var(--soft);padding:12px;border-radius:12px;min-width:0}
 #sicorp-guest-results .store-metric strong{font-size:21px;display:block}
`+storeStyle.textContent.split('\n').filter(line=>line.trim().startsWith('#sicorp-store-stats .')||line.trim().startsWith('#sicorp-store-stats h3')).join('\n').replaceAll('#sicorp-store-stats','#sicorp-guest-results')+`
 @media(max-width:590px){#sicorp-guest-results .stats-pair{grid-template-columns:1fr}#sicorp-guest-results .guest-metric{padding:10px 8px}#sicorp-guest-results .guest-metric strong{font-size:24px}}
`;
const accountMode=element('p','Cuenta invitada · Solo lectura');accountMode.id='sicorp-account-mode';accountMode.hidden=true;accountMode.setAttribute('role','status');document.querySelector('header').append(accountMode);
const previousRender=render;render=function(){previousRender();document.querySelector('header h1').textContent=names[store];paintAnalytics();paintStores();refreshDateControls();document.documentElement.classList.toggle('sicorp-readonly',readOnly);const catalogHeading=$('catalog').querySelector('h2');if(catalogHeading)catalogHeading.textContent=readOnly?'Consultar catálogo':'Registrar venta';accountMode.hidden=!readOnly;personalInsight.hidden=!unlocked||readOnly||(!meta.base&&empty(records));personalInsight.replaceChildren();if(!personalInsight.hidden)paintGuestInsight(statsFor(records),personalInsight);paintGuestResults();upload.hidden=readOnly;file.hidden=native||readOnly;welcomeSubtitle.textContent=readOnly?'Selecciona una tienda para consultar sus resultados, estadísticas y avances.':'Selecciona una tienda para consultar su rendimiento o registrar ventas.';};
const originalRestore=$('restore').onclick;
$('backup').onclick=()=>copy(JSON.stringify({version:2,store,records}));
$('restore').onclick=()=>{if(readOnly){notify('Cuenta invitada: solo lectura.');return;}const input=$('restoretext'),original=input.value;try{const data=JSON.parse(original);if(!((data.version===1&&store==='deprati')||(data.version===2&&data.store===store)))throw Error();input.value=JSON.stringify({version:1,records:data.records});originalRestore();}catch{notify('Respaldo inválido o de otra tienda.');}finally{input.value=original;}};


/* Administrative console preview: independent online authentication, read-only business totals. */
const adminEntry=element('button','Modo Admin');adminEntry.type='button';adminEntry.className='login-local';adminEntry.id='sicorp-admin-entry';
const privacyNotice=element('p','Los registros de ventas y correcciones se conservan para la gestión comercial. No se añade seguimiento de ubicación ni de actividad personal.');privacyNotice.className='login-message';
form.insertBefore(privacyNotice,foot);form.insertBefore(adminEntry,foot);
const adminDialog=element('dialog');adminDialog.id='sicorp-admin-dialog';
const adminTitle=element('h2','SICORP Admin');adminTitle.id='sicorp-admin-title';adminDialog.setAttribute('aria-labelledby',adminTitle.id);
const adminForm=element('form'),adminLabel=element('label','Contraseña administrativa'),adminPass=element('input'),adminSubmit=element('button','Acceder al panel'),adminClose=element('button','Volver'),adminStatus=element('p'),adminBody=element('div');
adminPass.id='sicorp-admin-key';adminLabel.htmlFor=adminPass.id;adminPass.type='password';adminPass.required=true;adminPass.autocomplete='current-password';adminPass.spellcheck=false;adminPass.autocapitalize='off';adminSubmit.type='submit';adminSubmit.className='full primary';adminClose.type='button';adminClose.className='full';adminStatus.setAttribute('role','status');adminBody.hidden=true;
adminForm.append(adminLabel,adminPass,adminSubmit);adminDialog.append(adminTitle,element('p','Administración comercial de solo lectura. Requiere una cuenta administrativa independiente y conexión a Internet.'),adminForm,adminStatus,adminBody,adminClose);document.body.append(adminDialog);
storeStyle.textContent+=`
#sicorp-admin-dialog{box-sizing:border-box;width:min(620px,calc(100vw - 24px));max-height:90dvh;overflow:auto;background:var(--surface);color:var(--text);border:1px solid var(--line);border-radius:20px;padding:22px}
#sicorp-rekey-dialog{box-sizing:border-box;width:min(420px,calc(100vw - 24px));padding:20px;background:var(--surface);color:var(--text);border:1px solid var(--line);border-radius:16px}#sicorp-rekey-dialog::backdrop{background:#0008}#sicorp-rekey-dialog form{display:grid;gap:12px}#sicorp-rekey-dialog h2{margin:0;font-size:22px}#sicorp-rekey-dialog p{margin:0;line-height:1.5;font-size:14px;color:var(--muted)}#sicorp-rekey-dialog [hidden]{display:none!important}#sicorp-rekey-dialog .full{width:100%;min-height:46px}#sicorp-rekey-dialog input{padding:12px;background:var(--soft);color:var(--text);border:1px solid var(--line);border-radius:10px}
#sicorp-admin-dialog::backdrop{background:var(--canvas);opacity:.95}
#sicorp-admin-dialog form{display:grid;gap:10px;margin:16px 0}
#sicorp-admin-dialog input{box-sizing:border-box;width:100%;padding:12px;background:var(--soft);color:var(--text);border:1px solid var(--line);border-radius:12px}
#sicorp-admin-dialog .admin-summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin:14px 0}
#sicorp-admin-dialog .admin-metric{padding:12px;border:1px solid var(--line);border-radius:12px;background:var(--soft)}
#sicorp-admin-dialog .admin-metric strong{display:block;font-size:24px;margin:6px 0}.admin-detail{display:grid;gap:12px;margin-top:12px}.sicorp-readonly #add,.sicorp-readonly #clear,.sicorp-readonly #restore,.sicorp-readonly #restoretext,.sicorp-readonly #sicorp-date-sales .sale-date-action,.sicorp-readonly [data-change],.sicorp-readonly .batch-stepper,.sicorp-readonly .batch-footer,.sicorp-readonly .batch-date-control,.sicorp-readonly .batch-hint,.sicorp-readonly #minus,.sicorp-readonly #plus,.sicorp-readonly #qty{display:none!important}.sicorp-readonly .batch-row{min-height:0!important}#sicorp-account-mode{margin:8px 0 0;padding:8px 12px;border-radius:8px;background:var(--surface);color:var(--text);font-weight:750;font-size:13px}#sicorp-account-mode[hidden]{display:none!important}
`;
let adminEpoch=0,adminToken=null,adminTimer=null;
function clearAdmin(){
 adminEpoch++;clearTimeout(adminTimer);adminTimer=null;
 const token=adminToken;adminToken=null;adminPass.value='';adminBody.replaceChildren();adminBody.hidden=true;adminForm.hidden=false;adminSubmit.disabled=false;adminStatus.textContent='';
 if(token)request('/auth/v1/logout?scope=local','POST',null,token).catch(()=>{});
}
function closeAdmin(){clearAdmin();if(adminDialog.open)adminDialog.close();}
adminEntry.onclick=()=>{if(!login.open||unlocked||enter.disabled)return;clearAdmin();adminDialog.showModal();};
adminClose.onclick=closeAdmin;
adminDialog.addEventListener('cancel',ev=>{ev.preventDefault();closeAdmin();});
adminDialog.addEventListener('close',clearAdmin);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&adminDialog.open)closeAdmin();});
window.addEventListener('pagehide',closeAdmin);
function paintAdmin(data){
 const grid=element('div');grid.className='admin-summary';
 const detail=element('div');detail.className='admin-detail';
 for(const [id,rows] of data){
  if(!Array.isArray(rows)||rows.length!==1)throw Error('Espacio comercial no disponible');
  const row=rows[0],history=canonical(row.records),s=statsFor(history);
  const card=element('section');card.className='admin-metric';card.append(element('h3',names[id]),element('strong',String(s.month)),element('p','Unidades este mes'),element('p','Unidades hoy: '+s.today),element('p','Revisión de nube: '+String(row.revision)));grid.append(card);
 const section=element('section');section.className='admin-metric';section.append(element('h3',names[id]+' · detalle comercial'));
 const dates=Object.keys(history).sort().reverse(),total=Object.values(history).reduce((n,rs)=>n+totalUnits(rs),0),rankings=new Map();
 for(const rs of Object.values(history))for(const x of rs){const p=catalog.find(p=>String(p.id)===String(x.id));const label=(id==='pycca'?String(p?.name||x.id).replace(/deconova/gi,'STYLO'):p?.name||x.id);rankings.set(label,(rankings.get(label)||0)+x.q);}
 section.append(element('p','Unidades históricas: '+total),element('p','Días con ventas: '+dates.length),element('p','Última fecha de venta: '+(dates[0]||'Sin registros')),element('p','Estado de nube: lectura correcta · revisión '+row.revision),element('h4','Ventas por fecha (últimos 14 días con registros)'));
 for(const d of dates.slice(0,14))section.append(element('p',d+' · '+totalUnits(history[d])+' unidades'));
 section.append(element('h4','Productos más vendidos'));
 for(const [p,q] of [...rankings].sort((a,b)=>b[1]-a[1]).slice(0,10))section.append(element('p',p+' · '+q+' unidades'));
 detail.append(section);
 }
 const roles=element('section');roles.className='admin-metric';roles.append(element('h3','Permisos y seguridad'),element('p','Invitada: consulta de ambas tiendas, sin escritura.'),element('p','Personal: consulta y registro comercial.'),element('p','Admin: consulta administrativa, sin escritura.'),element('p','Conexión actual: '+(native?'Android':'Web')+' · autenticación y lectura verificadas.'));
 adminBody.replaceChildren(element('h3','Resumen de las tiendas'),grid,roles,detail,element('p','Datos comerciales: unidades, no facturación. No se recopila seguimiento personal, ubicación ni aperturas individuales.'));adminBody.hidden=false;
}
adminForm.onsubmit=async ev=>{
 ev.preventDefault();if(adminSubmit.disabled||!adminDialog.open||unlocked)return;
 adminSubmit.disabled=true;const e=++adminEpoch,secret=adminPass.value;adminPass.value='';adminStatus.textContent='Verificando credenciales…';
 let token=null;
 try{
  const s=await request('/auth/v1/token?grant_type=password','POST',{email:'control@sicorp-ventas.example.com',password:secret},'');
  token=s?.access_token||null;
  if(e!==adminEpoch||!adminDialog.open)throw Error('Cancelado');
  if(!token||s.user?.app_metadata?.sicorp_control!==true||s.user?.app_metadata?.sicorp_admin===true)throw Error('No autorizado');
  adminToken=token;
  const data=await Promise.all(['deprati','pycca'].map(async id=>[id,await request(historyPath(id),'GET',null,token)]));
  if(e!==adminEpoch||!adminDialog.open)throw Error('Cancelado');
  paintAdmin(data);adminForm.hidden=true;adminStatus.textContent='Acceso administrativo verificado · solo lectura';
  adminTimer=setTimeout(closeAdmin,Math.min(300000,Math.max(1000,(Number(s.expires_in)||300)*1000-1000)));
 }catch(err){
  if(token)request('/auth/v1/logout?scope=local','POST',null,token).catch(()=>{});
  if(e===adminEpoch){adminToken=null;adminBody.replaceChildren();adminBody.hidden=true;adminStatus.textContent=err?.code===400||err?.code===401?'Contraseña administrativa incorrecta. Usa la clave de Modo Admin.':err?.code===429?'Demasiados intentos. Intenta nuevamente más tarde.':'Acceso administrativo no disponible. Comprueba la conexión y los permisos.';}
 }finally{if(e===adminEpoch)adminSubmit.disabled=false;}
};

status('Acceso privado');render();showLogin();
})();
