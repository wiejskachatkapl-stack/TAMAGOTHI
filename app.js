"use strict";
const $=id=>document.getElementById(id);
const fmt=new Intl.NumberFormat("pl-PL");
const KEY="krokozoo_offline_v1";
const detector=new MotionStepDetector();
let profile=loadProfile(), editing=false, state="idle", statusMessage="", gen=0;
let releaseLock=null, wake=null, wakePending=false, firstSample=false, lastSample=0, watchdog=null, installPrompt=null;
let storageBroken=false;
function localDay(d=new Date()){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")}
function validNick(n){return typeof n==="string"&&n.trim().length>=2&&n.trim().length<=24}
function loadProfile(){
 try{
  const raw=JSON.parse(localStorage.getItem(KEY)||"null");
  if(!raw||!validNick(raw.nick))return {nick:"",days:{}};
  const days={};
  for(const [d,n] of Object.entries(raw.days||{}))if(/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isSafeInteger(n)&&n>=0)days[d]=n;
  return {nick:raw.nick.trim(),days};
 }catch{return {nick:"",days:{}}}
}
function persist(){
 try{localStorage.setItem(KEY,JSON.stringify(profile));storageBroken=false;return true}
 catch{storageBroken=true;return false}
}
function text(id,v){if($(id).textContent!==String(v))$(id).textContent=v}
function hide(id,hidden){$(id).classList.toggle("hidden",hidden)}
function setStatus(label,help,color=""){text("statusText",label);text("statusHelp",help);$("statusDot").className="dot"+(color?" "+color:"")}
function canMeasure(){return window.isSecureContext&&typeof window.DeviceMotionEvent!=="undefined"}
function isMeasuring(){return state==="waiting"||state==="active"}
function render(){
 const has=validNick(profile.nick);
 hide("auth",has);hide("dashboard",!has);hide("editNick",!has);
 if(!has)return;
 const today=profile.days[localDay()]||0,total=Object.values(profile.days).reduce((a,b)=>a+b,0);
 text("greeting","Cześć, "+profile.nick+"!");
 text("today",fmt.format(today));text("total",fmt.format(total));
 text("dateText",new Intl.DateTimeFormat("pl-PL",{weekday:"long",day:"numeric",month:"long"}).format(new Date()));
 const warn=$("storageWarning");warn.hidden=!storageBroken;text("storageWarning",storageBroken?"Nie udało się zapisać kroku w pamięci przeglądarki. Dane mogą zniknąć po zamknięciu.":"");
 $("tracking").disabled=!canMeasure()||state==="permission";
 text("reading","Pomiar szacunkowy");
 if(!canMeasure()){
  setStatus("Brak dostępu do czujnika",window.isSecureContext?"Ta przeglądarka nie obsługuje pomiaru ruchu. Spróbuj w Chrome lub Safari na telefonie.":"Otwórz grę przez HTTPS (np. GitHub Pages), aby odczytywać czujnik ruchu.","error");text("tracking","Licznik niedostępny");return;
 }
 if(state==="permission"){setStatus("Uruchamianie","Zezwól na dostęp do czujnika ruchu.");text("tracking","Uruchamianie…");return}
 if(state==="waiting"){setStatus("Oczekiwanie na czujnik","Trzymaj telefon i odczekaj chwilę na pierwsze dane.");text("tracking","Zatrzymaj licznik");return}
 if(state==="active"){setStatus("Licznik aktywny","Odczytujemy ruch telefonu. Kroki są szacowane na bieżąco; pozostaw grę widoczną.","online");text("tracking","Zatrzymaj licznik");return}
 if(state==="paused"){setStatus("Pomiar wstrzymany",statusMessage||"Wznów pomiar po powrocie do gry.");text("tracking","Wznów licznik");return}
 if(state==="error"){setStatus("Nie można mierzyć",statusMessage,"error");text("tracking","Spróbuj ponownie");return}
 setStatus("Licznik wyłączony","Włącz licznik, aby rozpocząć test ze swoim telefonem.");text("tracking","Włącz licznik");
}
function addSteps(n){
 if(!isMeasuring()||document.hidden||n<=0)return;
 // If another page changed the local profile, merge the stored daily counters.
 const latest=loadProfile();if(validNick(latest.nick)&&!storageBroken)profile=latest;
 const day=localDay();profile.days[day]=(profile.days[day]||0)+n;persist();render();
}
function vectorMagnitude(a){
 if(!a||![a.x,a.y,a.z].every(v=>typeof v==="number"&&Number.isFinite(v)))return null;
 return Math.hypot(a.x,a.y,a.z);
}
function onMotion(e){
 if(!isMeasuring()||document.hidden)return;
 const m=vectorMagnitude(e.accelerationIncludingGravity)??vectorMagnitude(e.acceleration);
 if(m===null)return;
 const now=performance.now();lastSample=now;
 if(!firstSample){firstSample=true;state="active";render()}
 const amount=detector.push(m,now);
 if(amount>0)addSteps(amount);
}
async function tryWake(){
 if(wake||wakePending||!isMeasuring()||document.hidden||!$("wakeScreen").checked||!navigator.wakeLock)return;
 const epoch=gen;wakePending=true;
 try{
  const lock=await navigator.wakeLock.request("screen");
  if(epoch!==gen||!isMeasuring()||document.hidden||!$("wakeScreen").checked){await lock.release();return}
  wake=lock;lock.addEventListener("release",()=>{if(wake===lock)wake=null});
 }catch{}finally{wakePending=false}
}
function releaseWake(){const w=wake;wake=null;if(w)w.release().catch(()=>{})}
function acquireTabLock(epoch){
 if(!navigator.locks)return Promise.resolve(true);
 return new Promise(resolve=>{
  navigator.locks.request("krokozoo-motion:"+location.pathname,{ifAvailable:true},lock=>{
   if(!lock||epoch!==gen){resolve(false);return}
   return new Promise(release=>{releaseLock=release;resolve(true)});
  }).catch(()=>resolve(true));
 });
}
function stopMeasurement(next="idle",message=""){
 gen++;window.removeEventListener("devicemotion",onMotion);if(watchdog)clearInterval(watchdog);watchdog=null;
 if(releaseLock){releaseLock();releaseLock=null}
 releaseWake();detector.reset();firstSample=false;state=next;statusMessage=message;render();
}
async function startMeasurement(){
 if(!validNick(profile.nick)||state==="permission"||isMeasuring()||!canMeasure())return;
 const epoch=++gen;state="permission";statusMessage="";render();
 try{
  if(typeof DeviceMotionEvent.requestPermission==="function"){
   const permission=await DeviceMotionEvent.requestPermission();
   if(epoch!==gen)return;
   if(permission!=="granted"){stopMeasurement("error","Nie udzielono zgody na dostęp do czujnika ruchu. Sprawdź ustawienia przeglądarki.");return}
  }
  if(epoch!==gen)return;
  if(document.hidden){stopMeasurement("paused","Pomiar wymaga widocznej gry.");return}
  const gotLock=await acquireTabLock(epoch);
  if(epoch!==gen)return;
  if(!gotLock){stopMeasurement("error","Licznik jest już uruchomiony w innym oknie PWA. Zamknij tamten pomiar.");return}
  detector.reset();firstSample=false;lastSample=performance.now();state="waiting";
  window.addEventListener("devicemotion",onMotion,{passive:true});render();tryWake();
  watchdog=setInterval(()=>{
   if(!isMeasuring())return;
   if(document.hidden){stopMeasurement("paused","Gra została ukryta lub ekran wygaszony. Wznów pomiar po powrocie.");return}
   if(performance.now()-lastSample>8000){stopMeasurement("error","Brak danych z czujnika. Sprawdź uprawnienie do czujników ruchu w przeglądarce i spróbuj ponownie.")}
  },700);
 }catch(e){if(epoch===gen)stopMeasurement("error","Nie udało się uzyskać dostępu do czujnika. Sprawdź ustawienia przeglądarki.")}
}
$("profileForm").onsubmit=e=>{
 e.preventDefault();const n=$("nick").value.trim();
 if(!validNick(n)){text("profileError","Nick musi mieć od 2 do 24 znaków.");return}
 const old=profile;profile={nick:n,days:{}};
 if(!persist()){profile=old;text("profileError","Brak dostępu do pamięci lokalnej. Otwórz aplikację w zwykłej przeglądarce.");return}
 text("profileError","");document.activeElement?.blur();render();
};
$("tracking").onclick=()=>{if(isMeasuring())stopMeasurement();else startMeasurement()};
$("wakeScreen").onchange=()=>{$("wakeScreen").checked?tryWake():releaseWake()};
$("editNick").onclick=()=>{editing=!editing;hide("editPanel",!editing);if(editing){$("newNick").value=profile.nick;text("editError","");$("newNick").focus()}};
$("cancelEdit").onclick=()=>{editing=false;hide("editPanel",true)};
$("editForm").onsubmit=e=>{
 e.preventDefault();const n=$("newNick").value.trim();
 if(!validNick(n)){text("editError","Nick musi mieć od 2 do 24 znaków.");return}
 const old=profile.nick;profile.nick=n;
 if(!persist()){profile.nick=old;text("editError","Nie udało się zapisać nicku.");return}
 editing=false;hide("editPanel",true);document.activeElement?.blur();render();
};
window.addEventListener("storage",e=>{if(e.key===KEY){profile=loadProfile();if(!validNick(profile.nick))stopMeasurement();render()}});
document.addEventListener("visibilitychange",()=>{
 if(document.hidden&&(isMeasuring()||state==="permission"))stopMeasurement("paused","Gra została ukryta lub ekran wygaszony. Wznów pomiar po powrocie.");
 else if(!document.hidden){if(!storageBroken)profile=loadProfile();render()}
});
window.addEventListener("pagehide",()=>{if(isMeasuring()||state==="permission")stopMeasurement("paused","Pomiar zatrzymany przy opuszczeniu gry.")});
window.addEventListener("beforeinstallprompt",event=>{event.preventDefault();installPrompt=event;hide("install",false)});
$("install").onclick=async()=>{if(installPrompt){await installPrompt.prompt();installPrompt=null;hide("install",true)}};
if("serviceWorker" in navigator&&location.protocol!=="file:")navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"}).catch(()=>{});
render();
setInterval(()=>{if(!document.hidden)render()},1500);
