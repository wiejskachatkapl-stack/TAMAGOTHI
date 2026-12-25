"use strict";
const $=id=>document.getElementById(id);
const LOCAL={cfg:"krokozoo_v1001_config",session:"krokozoo_v1001_session"};
function read(key){try{return JSON.parse(localStorage.getItem(key))}catch{return null}}
function write(key,value){if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,JSON.stringify(value))}
function configOf(data){
  if(!data)return null;
  const apiKey=String(data.apiKey||"").trim(), raw=String(data.databaseURL||"").trim();
  if(!/^[A-Za-z0-9_-]{20,128}$/.test(apiKey))return null;
  try{
    const url=new URL(raw);
    if(url.protocol!=="https:"||url.port||url.username||url.password||url.search||url.hash||url.pathname!=="/"||!/^([a-z0-9-]+\.)+(firebaseio\.com|firebasedatabase\.app)$/.test(url.hostname))return null;
    return {apiKey,databaseURL:url.origin};
  }catch{return null}
}
function cfgKey(c){return c?c.databaseURL+"|"+c.apiKey:""}
let cfg=configOf(read(LOCAL.cfg))||configOf(window.KROKOZOO_FIREBASE);
let session=read(LOCAL.session);
if(!session||session.config!==cfgKey(cfg)||!session.uid||!session.refreshToken)session=null;
let signup=false,demo=false,version=0,refreshing=false,syncing=false,lastData=null,nick="",timer=null;
const polish=new Intl.NumberFormat("pl-PL");
function localDate(d=new Date()){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")}
function dateLabel(){return new Intl.DateTimeFormat("pl-PL",{weekday:"long",day:"numeric",month:"long"}).format(new Date())}
function setStatus(status,help,color=""){ $("syncStatus").textContent=status;$("syncHelp").textContent=help;$("statusDot").className="dot"+(color?" "+color:"");}
function errorText(e){
 const s=String(e?.message||"");
 if(/EMAIL_EXISTS/.test(s))return "Konto z tym adresem już istnieje.";
 if(/INVALID_LOGIN_CREDENTIALS|EMAIL_NOT_FOUND|INVALID_PASSWORD|INVALID_EMAIL/.test(s))return "Nieprawidłowy e-mail lub hasło.";
 if(/WEAK_PASSWORD/.test(s))return "Hasło musi mieć co najmniej 6 znaków.";
 if(/OPERATION_NOT_ALLOWED/.test(s))return "Włącz logowanie Email/Password w Firebase.";
 if(/Permission denied|PERMISSION_DENIED|HTTP 401|HTTP 403/i.test(s))return "Brak uprawnień Firebase. Sprawdź reguły bazy.";
 if(/API_KEY_INVALID|INVALID_API_KEY/i.test(s))return "Nieprawidłowy klucz API Firebase.";
 if(/TOKEN_EXPIRED|INVALID_REFRESH_TOKEN|USER_DISABLED|USER_NOT_FOUND|INVALID_GRANT/i.test(s))return "Sesja wygasła. Zaloguj się ponownie.";
 if(/Failed to fetch|NetworkError|timeout|abort|network/i.test(s))return "Brak połączenia z Firebase. Sprawdź internet i konfigurację.";
 return "Nie udało się połączyć z Firebase. Sprawdź konfigurację i reguły.";
}
async function request(url,options={}){
 const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),15000);
 try{
  const response=await fetch(url,{...options,signal:controller.signal,cache:"no-store"});
  let data;try{data=await response.json()}catch{data=null}
  if(!response.ok)throw new Error(data?.error?.message||data?.error||"HTTP "+response.status);
  return data;
 }finally{clearTimeout(timeout)}
}
function saveSession(){write(LOCAL.session,session)}
async function authenticate(email,password,create){
 const route=create?"signUp":"signInWithPassword";
 const c=cfg;
 const r=await request("https://identitytoolkit.googleapis.com/v1/accounts:"+route+"?key="+encodeURIComponent(c.apiKey),{
  method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,password,returnSecureToken:true})});
 return {uid:r.localId,email:r.email||email,refreshToken:r.refreshToken,idToken:r.idToken,expires:Date.now()+Number(r.expiresIn)*1000,config:cfgKey(c)};
}
async function token(s,force=false){
 if(s!==session)throw new Error("session changed");
 if(!force&&s.idToken&&s.expires-Date.now()>90000)return s.idToken;
 if(refreshing)return refreshing;
 refreshing=(async()=>{
  const data=await request("https://securetoken.googleapis.com/v1/token?key="+encodeURIComponent(cfg.apiKey),{
   method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"refresh_token",refresh_token:s.refreshToken})});
  if(s!==session||data.user_id!==s.uid)throw new Error("session changed");
  s.refreshToken=data.refresh_token;s.idToken=data.id_token;s.expires=Date.now()+Number(data.expires_in)*1000;saveSession();return s.idToken;
 })();
 try{return await refreshing}finally{refreshing=false}
}
async function db(s,path,method="GET",body=null){
 const c=cfg;if(s!==session||cfgKey(c)!==s.config)throw new Error("session changed");
 const root=c.databaseURL+"/krokozoo_v1/users/"+encodeURIComponent(s.uid)+(path?"/"+path:"")+".json";
 const id=await token(s);
 if(s!==session)throw new Error("session changed");
 const opt={method};if(body!==null){opt.headers={"Content-Type":"application/json"};opt.body=JSON.stringify(body)}
 return request(root+"?auth="+encodeURIComponent(id),opt);
}
function aggregate(raw){
 const days={};let any=false;
 for(const device of Object.values(raw||{})){
  if(!device||typeof device!=="object")continue;
  for(const [d,n] of Object.entries(device)){
   if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isInteger(n)||n<0||n>300000)continue;
   any=true;days[d]=Math.max(days[d]||0,n);
  }
 }
 return {days,any,total:Object.values(days).reduce((a,b)=>a+b,0)};
}
function showAuth(){
 version++;if(timer)clearInterval(timer);timer=null;
 demo=false;lastData=null;nick="";$("auth").classList.remove("hidden");$("dashboard").classList.add("hidden");$("logout").classList.add("hidden");
 $("email").value=session?.email||"";$("password").value="";$("authError").textContent="";setSignup(false);updateConfigNotice();
}
function updateConfigNotice(){
 $("noConfig").classList.toggle("hidden",!!cfg);
 $("authSubmit").disabled=!cfg;
}
function setSignup(active){
 signup=active;$("nickField").classList.toggle("hidden",!active);$("nick").required=active;
 $("authTitle").textContent=active?"Rozpocznij przygodę":"Witaj ponownie!";
 $("authIntro").textContent=active?"Stwórz wspólne konto gry i krokomierza.":"Zaloguj się do swojego świata zwierząt.";
 $("authSubmit").textContent=active?"Utwórz konto":"Zaloguj się";
 $("switchAuth").textContent=active?"Masz już konto? Zaloguj się":"Nie masz konta? Utwórz profil";
 $("password").autocomplete=active?"new-password":"current-password";$("authError").textContent="";
}
function renderCounters(){
 $("dateText").textContent=dateLabel();
 if(!lastData||!lastData.any){$("today").textContent="—";$("total").textContent="—";return}
 $("today").textContent=polish.format(lastData.days[localDate()]||0);$("total").textContent=polish.format(lastData.total);
}
function showDash(isDemo=false){
 version++;demo=isDemo;nick=demo?"Gość":session.email.split("@")[0];lastData=null;renderCounters();
 $("greeting").textContent="Cześć, "+nick+"!";$("auth").classList.add("hidden");$("dashboard").classList.remove("hidden");$("logout").classList.remove("hidden");
 $("modeLabel").textContent=demo?"Tryb testowy":"Konto online";$("refresh").disabled=demo;$("nicknameButton").classList.toggle("hidden",demo);
 $("lastSync").textContent="Oczekiwanie na dane";
 if(timer)clearInterval(timer);timer=null;
 if(demo){setStatus("Tryb testowy","Nie ma danych z telefonu. Połącz Firebase i zaloguj się na to samo konto w PWA i APK.");return}
 setStatus("Łączenie…","Pobieranie danych z krokomierza.");
 sync();timer=setInterval(()=>{if(document.visibilityState==="visible")sync()},15000);
}
async function sync(){
 if(demo||!session||syncing)return;
 syncing=true;const stamp=version,s=session;$("refresh").disabled=true;
 try{
  const data=await db(s,"");
  if(stamp!==version||s!==session)return;
  nick=typeof data?.profile?.nick==="string"?data.profile.nick:s.email.split("@")[0];
  $("greeting").textContent="Cześć, "+nick+"!";
  lastData=aggregate(data?.steps);renderCounters();
  $("lastSync").textContent="Odczyt "+new Date().toLocaleTimeString("pl-PL",{hour:"2-digit",minute:"2-digit"});
  if(lastData.any)setStatus("Dane z Firebase odebrane","Kroki są odczytywane z Twojego konta. Uruchom krokomierz podczas spaceru.","online");
  else setStatus("Czekamy na pierwszy odczyt","Zaloguj się w APK na ten sam e-mail i uruchom licznik. Wynik pojawi się po synchronizacji.");
 }catch(e){if(stamp===version){setStatus("Nie można odświeżyć",errorText(e),"error");$("lastSync").textContent=lastData?"Ostatni odczyt pozostaje widoczny":"Brak odczytu";}}
 finally{syncing=false;if(stamp===version)$("refresh").disabled=demo;else if(!demo&&session)sync()}
}
$("switchAuth").onclick=()=>setSignup(!signup);
$("settings").onclick=()=>{ $("apiKey").value=cfg?.apiKey||"";$("databaseURL").value=cfg?.databaseURL||"";$("configError").textContent="";$("configDialog").showModal(); };
$("closeSettings").onclick=()=>$("configDialog").close();
$("configForm").onsubmit=e=>{
 e.preventDefault();const next=configOf({apiKey:$("apiKey").value,databaseURL:$("databaseURL").value});
 if(!next){$("configError").textContent="Wpisz poprawny API key i pełny adres HTTPS Realtime Database.";return}
 if(cfgKey(next)!==cfgKey(cfg)){session=null;saveSession();cfg=next;write(LOCAL.cfg,cfg);showAuth()}
 $("configDialog").close();updateConfigNotice();
};
$("authForm").onsubmit=async e=>{
 e.preventDefault();if(!cfg)return;
 const player=$("nick").value.trim(),email=$("email").value.trim(),password=$("password").value,create=signup;
 if(create&&player.length<2){$("authError").textContent="Podaj nick (minimum 2 znaki).";return}
 const stamp=version;$("authSubmit").disabled=true;$("authError").textContent="";$("authSubmit").textContent="Łączenie…";
 try{
  const s=await authenticate(email,password,create);if(stamp!==version)return;
  session=s;saveSession();$("password").value="";
  if(create)try{await db(s,"profile","PUT",{nick:player})}catch(err){/* konto istnieje; nick można uzupełnić po zalogowaniu */}
  if(stamp===version)showDash();
 }catch(err){if(stamp===version)$("authError").textContent=errorText(err)}
 finally{if(stamp===version){$("authSubmit").textContent=create?"Utwórz konto":"Zaloguj się";updateConfigNotice()}}
};
$("demo").onclick=()=>showDash(true);
$("logout").onclick=()=>{session=null;saveSession();showAuth()};
$("refresh").onclick=sync;
$("nicknameButton").onclick=()=>{$("newNick").value=nick;$("nickError").textContent="";$("nickDialog").showModal()};
$("closeNick").onclick=()=>$("nickDialog").close();
$("nickForm").onsubmit=async e=>{
 e.preventDefault();if(!session)return;const value=$("newNick").value.trim();if(value.length<2||value.length>24)return;
 try{await db(session,"profile","PUT",{nick:value});$("nickDialog").close();sync()}
 catch(err){$("nickError").textContent=errorText(err)}
};
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"&&session&&!demo){renderCounters();sync()}});
window.addEventListener("online",()=>{if(session&&!demo)sync()});
let installPrompt;
window.addEventListener("beforeinstallprompt",event=>{event.preventDefault();installPrompt=event;$("install").classList.remove("hidden")});
$("install").onclick=async()=>{if(installPrompt){await installPrompt.prompt();installPrompt=null;$("install").classList.add("hidden")}};
if("serviceWorker" in navigator&&location.protocol!=="file:")navigator.serviceWorker.register("./sw.js").catch(()=>{});
if(session)showDash();else showAuth();
