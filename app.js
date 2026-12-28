"use strict";
const $=id=>document.getElementById(id);
const fmt=new Intl.NumberFormat("pl-PL");
const KEY="krokozoo_offline_v1";
const native=window.KrokoNative||null;
let nativeState=null,lastNativeJson="";
const detector=new MotionStepDetector();
let profile=loadProfile(), editing=false, state="idle", statusMessage="", gen=0;
let releaseLock=null, wake=null, wakePending=false, firstSample=false, lastSample=0, watchdog=null, installPrompt=null;
let storageBroken=false;
// An explicit user permission lasts in memory for this page session only.
let motionGranted=false,autoResume=false;
function localDay(d=new Date()){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")}
function validBreed(b){return b==="dachshund"||b==="schnauzer"||b==="cat"}
function validNick(n){return typeof n==="string"&&n.trim().length>=2&&n.trim().length<=24}
function loadProfile(){
 try{
  const raw=JSON.parse(localStorage.getItem(KEY)||"null");
  if(!raw||!validNick(raw.nick))return {nick:"",days:{}};
  const days={};
  for(const [d,n] of Object.entries(raw.days||{}))if(/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isSafeInteger(n)&&n>=0)days[d]=n;
  return {nick:raw.nick.trim(),days,rank:raw.rank||{},breed:validBreed(raw.breed)?raw.breed:"",petBase:Number.isSafeInteger(raw.petBase)&&raw.petBase>=0?raw.petBase:0,petSpent:Number.isSafeInteger(raw.petSpent)&&raw.petSpent>=0?raw.petSpent:0,lastCare:raw.lastCare||"",sleepFrom:validSchedule(raw.sleepFrom,raw.sleepTo)?raw.sleepFrom:-1,sleepTo:validSchedule(raw.sleepFrom,raw.sleepTo)?raw.sleepTo:-1,vitals:raw.vitals&&typeof raw.vitals==="object"?raw.vitals:null};
 }catch{return {nick:"",days:{}}}
}
function persist(){
 try{localStorage.setItem(KEY,JSON.stringify(profile));storageBroken=false;return true}
 catch{storageBroken=true;return false}
}
function text(id,v){if($(id).textContent!==String(v))$(id).textContent=v}
function counter(id,n){
 const value=n===null?"—":fmt.format(n),el=$(id);
 text(id,value);el.classList.toggle("long-number",value.length>6);el.classList.toggle("very-long-number",value.length>9);
}
function hide(id,hidden){$(id).classList.toggle("hidden",hidden)}
function setStatus(label,help,color=""){
 text("statusText",label);text("statusHelp",help);$("statusDot").className="dot"+(color?" "+color:"");$("meterDot").className="dot"+(color?" "+color:"");
 text("reading",color==="online"?"Aktywny":color==="error"?"Błąd":"Pomiar");
}
function syncSettingsAction(){
 const button=$("tracking"),copy=$("settingsTracking");
 hide("settingsTracking",button.classList.contains("hidden"));copy.disabled=button.disabled;copy.textContent=button.textContent;
}
const statusObserver=new MutationObserver(syncSettingsAction);
statusObserver.observe($("tracking"),{attributes:true,childList:true,characterData:true,subtree:true});
$("settingsTracking").onclick=()=>{$("settingsDialog").close();$("tracking").click()};
let careToast=null;
function showCareMessage(message){
 text("careMessage",message);clearTimeout(careToast);careToast=setTimeout(()=>text("careMessage",""),2200);
}
function canMeasure(){return window.isSecureContext&&typeof window.DeviceMotionEvent!=="undefined"}
function isMeasuring(){return state==="waiting"||state==="active"}
function render(){
 if(native){renderNative();return}
 const has=validNick(profile.nick);
 hide("auth",has);hide("dashboard",!has);hide("editNick",!has);hide("meterPill",!has);hide("openRanking",!has);
 if(!has){window.KrokoShop?.sync(0,false);return;}
 const today=profile.days[localDay()]||0,total=Object.values(profile.days).reduce((a,b)=>a+b,0);
 text("greeting","Cześć, "+profile.nick+"!");
 const pet=localPet(total);renderPet(pet);
 if(recordLocalRank(pet))persist();
 counter("today",today);counter("total",total);window.KrokoShop?.sync(total,true);
 text("dateText",new Intl.DateTimeFormat("pl-PL",{weekday:"long",day:"numeric",month:"long"}).format(new Date()));
 const warn=$("storageWarning");warn.hidden=!storageBroken;text("storageWarning",storageBroken?"Nie udało się zapisać kroku w pamięci przeglądarki. Dane mogą zniknąć po zamknięciu.":"");
 $("tracking").disabled=!canMeasure()||state==="permission";
 text("reading","Pomiar szacunkowy");
 if(!canMeasure()){
  setStatus("Brak dostępu do czujnika",window.isSecureContext?"Ta przeglądarka nie obsługuje pomiaru ruchu. Spróbuj w Chrome lub Safari na telefonie.":"Otwórz grę przez HTTPS (np. GitHub Pages), aby odczytywać czujnik ruchu.","error");text("tracking","Licznik niedostępny");return;
 }
 if(state==="permission"){setStatus("Uruchamianie","Zezwól na dostęp do czujnika ruchu.");text("tracking","Uruchamianie…");return}
 if(state==="waiting"){setStatus("Oczekiwanie na czujnik","Trzymaj telefon i odczekaj chwilę na pierwsze dane.");text("tracking","Zatrzymaj licznik");return}
 if(state==="active"){setStatus("Licznik aktywny","Pomiar testowy z czujnika ruchu. Kroki są szacowane tylko podczas widocznej gry.","online");text("tracking","Zatrzymaj licznik");return}
 if(state==="paused"){setStatus("Pomiar wstrzymany",statusMessage||"Wznów pomiar po powrocie do gry.");text("tracking","Wznów licznik");return}
 if(state==="error"){setStatus("Nie można mierzyć",statusMessage,"error");text("tracking","Spróbuj ponownie");return}
 setStatus("Licznik wyłączony","Włącz licznik i na iPhonie zezwól na dostęp do ruchu i orientacji.");text("tracking","Włącz licznik");
}
function renderNative(){
 let s,raw;try{raw=native.getState();if(raw===lastNativeJson)return;s=JSON.parse(raw)}catch{return}
 if(!s||s.mode!=="health")return;
 nativeState=s;lastNativeJson=raw;
 const has=validNick(s.nick);hide("auth",has);hide("dashboard",!has);hide("editNick",!has);hide("meterPill",!has);hide("openRanking",!has);
 text("privacyLocal","Profil i dane kroków zapisują się tylko na tym telefonie.");
 if(!has){window.KrokoShop?.sync(0,false);return;}
 text("greeting","Cześć, "+s.nick+"!");renderPet(s);
 counter("today",s.today??null);
 counter("total",s.total??null);window.KrokoShop?.sync(s.total,true);
 // The native ledger supplies both numbers from a single daily snapshot.
 text("reading",s.liveActive?"Pomiar na żywo":"Krokomierz");
 const date=new Date(s.date+"T12:00:00");
 if(!Number.isNaN(date.getTime()))text("dateText",new Intl.DateTimeFormat("pl-PL",{weekday:"long",day:"numeric",month:"long"}).format(date));
 hide("wakeRow",true);hide("nativePrivacy",false);hide("settingsDetails",false);
 hide("nativeSettings",!s.available);
 $("tracking").disabled=s.busy||!s.available;
 if(!s.available){setStatus("Health Connect niedostępny","Sprawdź aktualizacje systemu. Potrzebny Android 14 lub nowszy z obsługą Health Connect.","error");hide("tracking",false);text("tracking","Niedostępny");return}
 if(!s.permitted){setStatus("Połącz z Health Connect",s.status==="permission"&&s.message?s.message:"Jednorazowo zezwól na odczyt kroków. Nie potrzebujesz konta ani e-maila.");hide("tracking",false);text("tracking",s.busy?"Oczekiwanie na zgodę…":"Zezwól na odczyt kroków");return}
 if(s.liveActive){
  setStatus("Licznik aktywny",s.liveKind==="counter"?"Kroki są zliczane automatycznie. Wynik może odświeżać się z kilkusekundowym opóźnieniem.":s.nativeTracking?"Kroki są zliczane automatycznie, również po zamknięciu gry.":"Kroki są zliczane automatycznie podczas otwartej gry.","online");
  hide("tracking",true);return;
 }
 if(s.liveAvailable&&!s.livePermitted){
  setStatus("Włącz szybki pomiar","Zezwól na aktywność fizyczną, aby kroki podczas gry pojawiały się na bieżąco.");
  hide("tracking",false);text("tracking",s.busy?"Oczekiwanie…":"Zezwól na aktywność fizyczną");return;
 }
 if(s.status==="loading"||s.busy){setStatus("Odczyt kroków","Pobieramy najnowszy wynik z systemu.");hide("tracking",true);return}
 if(s.status==="error"){setStatus("Nie można odczytać danych",s.message||"Sprawdź ustawienia Health Connect.","error");hide("tracking",false);text("tracking","Spróbuj ponownie");return}
 if(s.status==="ready"){
  setStatus(s.nativeTracking?"Automatyczny licznik połączony":"Health Connect połączony",s.message||"Wyniki są odświeżane automatycznie.","online");
  hide("tracking",true);return
 }
 setStatus("Health Connect połączony","Oczekiwanie na pierwszy odczyt.");hide("tracking",true);
}
const BREEDS={
 dachshund:{name:"Jamnik długowłosy",file:"jamnik",age:["","Maleńki kasztanowy jamnik na brzuszku","Kasztanowy jamnik stawiający pierwsze kroki","Starszy szczeniak jamnika długowłosego","Pięciomiesięczny jamnik","Roczny jamnik","Dorosły jamnik długowłosy","Dziewięcioletni jamnik","Piętnastoletni jamnik – senior"],playPhotos:true},
 schnauzer:{name:"Sznaucer średni",file:"sznaucer",age:["","Maleńki sznaucer","Sznaucer stawiający pierwsze kroki","Szczeniak sznaucera","Pięciomiesięczny sznaucer","Roczny sznaucer","Dorosły sznaucer średni","Dziewięcioletni sznaucer","Piętnastoletni sznaucer – senior"],playPhotos:false},
 cat:{name:"Kot brytyjski długowłosy",file:"kot-brytyjski",age:["","Maleńki kociak brytyjski","Kociak brytyjski","Młody kot brytyjski długowłosy","Dorastający kot brytyjski","Młody dorosły kot brytyjski","Dorosły kot brytyjski długowłosy","Starszy kot brytyjski","Kot brytyjski – senior"],playPhotos:true}
};
const UNLOCK=300, MEDICINE_BASE=100, MEDICINE_PER_MINUTE=2, ILLNESS_THRESHOLD=25, ILLNESS_RULES_VERSION=1020, STEPS_PER_PERCENT=10, STAGE_COST=300, STAGE_COUNT=8, CARE_THRESHOLD=90;
const MINUTE=60000,HOUR=60*MINUTE,FOOD_INTERVAL=70*MINUTE,WATER_INTERVAL=80*MINUTE,FUN_INTERVAL=90*MINUTE,CLEAN_INTERVAL=120*MINUTE;
const OLD_FOOD=45*MINUTE,OLD_WATER=50*MINUTE,OLD_FUN=HOUR,OLD_CLEAN=90*MINUTE,TEMPO_RULES_VERSION=1035;
const MID_FOOD=30*MINUTE,MID_WATER=35*MINUTE,MID_FUN=40*MINUTE,MID_CLEAN=HOUR;
const PREV_FOOD=25*MINUTE,PREV_WATER=30*MINUTE,PREV_FUN=35*MINUTE,PREV_CLEAN=45*MINUTE;
function timing(v,old,mid,previous,current){return (v.tempoRules||0)<1023?old:v.tempoRules<1025?mid:v.tempoRules<TEMPO_RULES_VERSION?previous:current}
const BATH_SPEED_INCREMENT=20,MAX_MISSED_BATHS=5;
function cleanRate(v){return 100+BATH_SPEED_INCREMENT*Math.max(0,Math.min(MAX_MISSED_BATHS,Number(v.missedBathDays)||0))}
function cleanTiming(v){return Math.floor(timing(v,OLD_CLEAN,MID_CLEAN,PREV_CLEAN,CLEAN_INTERVAL)/20*100/cleanRate(v))*20}
function bathedToday(v,now){return v.lastBathDay===localDay(new Date(now))}
function rescaledAt(now,previous,oldInterval,newInterval){if(previous>now)return previous;const age=Math.max(0,now-previous);return now-Math.floor(age/oldInterval)*newInterval-Math.floor((age%oldInterval)*newInterval/oldInterval)}
const LOSS_RATE=5,MAX_LOSS=30,MAX_DEV=(STAGE_COUNT-1)*STAGE_COST,ILLNESS_GRACE=HOUR,SLEEP_RATE=20,NAP_LENGTH=2*HOUR,RULES_VERSION=1013;
function validSchedule(from,to){return Number.isInteger(from)&&Number.isInteger(to)&&from>=0&&from<1440&&to>=0&&to<1440&&(to-from+1440)%1440>=480;}
function scheduled(v){return validSchedule(v.sleepFrom,v.sleepTo)}
function nightLocked(v){return scheduled(v)&&v.sleepStarted>0&&!v.nap}
function clockBoundary(now,minute,dayOffset=0){const d=new Date(now);return new Date(d.getFullYear(),d.getMonth(),d.getDate()+dayOffset,Math.floor(minute/60),minute%60).getTime()}
function scheduledAt(v,now){
 let from=clockBoundary(now,v.sleepFrom),to=clockBoundary(now,v.sleepTo);
 if(from>now)from=clockBoundary(now,v.sleepFrom,-1);
 if(to>now)to=clockBoundary(now,v.sleepTo,-1);
 return from>to;
}
function nextSleepBoundary(v,now){
 let from=clockBoundary(now,v.sleepFrom),to=clockBoundary(now,v.sleepTo);
 if(from<=now)from=clockBoundary(now,v.sleepFrom,1);
 if(to<=now)to=clockBoundary(now,v.sleepTo,1);
 return Math.min(from,to);
}
function alignSchedule(v,now){
 let changed=false;
 if(scheduledAt(v,now)){
  if(v.nap&&v.sleepStarted>0){wakeLocal(v,now);changed=true;}
  if(!v.sleepStarted){v.sleepStarted=now;v.nap=false;changed=true;}
 }else if(nightLocked(v)){wakeLocal(v,now);changed=true;}
 return changed;
}
function reconcileRest(v,now){
 if(!scheduled(v))return expireNap(v,now);
 if(!(v.restCursor>0)){v.restCursor=now;return alignSchedule(v,now)}
 if(now<v.restCursor)return false;
 let cursor=v.restCursor,changed=false;
 while(cursor<now){
  let next=nextSleepBoundary(v,cursor);
  if(v.nap&&v.sleepStarted)next=Math.min(next,v.sleepStarted+NAP_LENGTH);
  if(next>now)break;
  if(next<=cursor){changed=expireNap(v,cursor)||changed;next=nextSleepBoundary(v,cursor);if(next>now)break;}
  changed=expireNap(v,next)||changed;changed=alignSchedule(v,next)||changed;cursor=next;
 }
 v.restCursor=now;return alignSchedule(v,now)||changed;
}
function configureSleep(v,from,to,now){
 if(!validSchedule(from,to)||nightLocked(v))return false;
 if(v.sleepStarted&&!v.nap)wakeLocal(v,now);
 v.sleepFrom=from;v.sleepTo=to;v.restCursor=now;alignSchedule(v,now);return true;
}
function parseClock(value){if(!/^\d{2}:\d{2}$/.test(value))return -1;const [h,m]=value.split(":").map(Number);return h<24&&m<60?h*60+m:-1}
function formatClock(n){return String(Math.floor(n/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0")}
function durationLabel(from,to){const mins=(to-from+1440)%1440;return Math.floor(mins/60)+" godz."+(mins%60?" "+(mins%60)+" min":"")}
function sleepClock(v,realNow){
 const start=v.sleepStarted||0,offset=v.sleepOffset||0;
 if(start<=0)return realNow-offset;
 const duration=Math.max(0,realNow-start);
 return start-offset+(v.nap?Math.floor(Math.min(duration,NAP_LENGTH)/2)+Math.max(0,duration-NAP_LENGTH):Math.floor(duration/SLEEP_RATE));
}
function wakeLocal(v,realNow){
 let duration=Math.max(0,realNow-v.sleepStarted);if(v.nap)duration=Math.min(duration,NAP_LENGTH);
 v.sleepOffset=(v.sleepOffset||0)+duration-Math.floor(duration/(v.nap?2:SLEEP_RATE));v.sleepStarted=0;v.nap=false;
}
function expireNap(v,realNow){
 if(v.nap&&v.sleepStarted>0&&realNow-v.sleepStarted>=NAP_LENGTH){wakeLocal(v,v.sleepStarted+NAP_LENGTH);return true;}return false;
}
function growLocal(v,amount){
 v.development=Math.min(MAX_DEV,v.development+amount);
 v.stage=Math.max(v.stage,1+Math.min(STAGE_COUNT-1,Math.floor(v.development/STAGE_COST)));
}
function updateLocalIllness(v,now){
 if(now<v.watch)return false;
 const criticalAt=(at,interval)=>at+(100-ILLNESS_THRESHOLD)*(interval/20);

 const first=Math.min(criticalAt(v.fedAt,timing(v,OLD_FOOD,MID_FOOD,PREV_FOOD,FOOD_INTERVAL)),criticalAt(v.waterAt,timing(v,OLD_WATER,MID_WATER,PREV_WATER,WATER_INTERVAL)),criticalAt(v.cleanAt,cleanTiming(v)));
 let changed=false;
 if(now>=first){
  if(!v.criticalSince){v.criticalSince=Math.max(v.watch,first);changed=true;}
  if(!v.sick&&now-v.criticalSince>=ILLNESS_GRACE){v.sick=true;changed=true;}
 }else if(v.criticalSince){
  if(v.sick)v.sickNeglectMs=(v.sickNeglectMs||0)+Math.max(0,now-v.criticalSince);
  v.criticalSince=0;changed=true;
 }
 if(v.sick&&!v.daySick){v.daySick=true;changed=true;}
 return changed;
}
function medicineCostLocal(v,now){
 return MEDICINE_BASE+MEDICINE_PER_MINUTE*Math.floor(((v.sickNeglectMs||0)+(v.criticalSince?Math.max(0,now-v.criticalSince):0))/MINUTE);
}
function medicineCost(p){
 return Math.max(MEDICINE_BASE,Number(p?.petMedicineCost)||MEDICINE_BASE);
}
function advanceLocalNeeds(v,realNow){
 let changed=reconcileRest(v,realNow);const now=sleepClock(v,realNow),elapsed=at=>Math.max(0,now-at);
 const due=Math.min(MAX_LOSS/LOSS_RATE,Math.max(0,Math.floor((elapsed(v.cleanAt)-4*cleanTiming(v)+(v.cleanPenaltyOffset||0))/HOUR)));
 if(due>v.ticks){const loss=Math.min(v.development,Math.max(0,MAX_LOSS-v.lost),(due-v.ticks)*LOSS_RATE);v.development-=loss;v.lost+=loss;v.ticks=due;changed=true;}
 changed=updateLocalIllness(v,now)||changed;
 return changed;
}
function advanceLocal(v,realNow){
 const today=localDay(new Date(realNow));let changed=false;
 if(v.rules!==RULES_VERSION){
  expireNap(v,realNow);const now=sleepClock(v,realNow);
  v.fedAt=v.waterAt=v.playedAt=v.cleanAt=v.watch=now;v.ticks=v.lost=v.foodCriticalSince=v.criticalSince=v.cleanPenaltyOffset=0;v.sickNeglectMs=v.sick?ILLNESS_GRACE:0;
  v.rules=RULES_VERSION;v.bonusDate=today;v.careMask=0;v.daySick=!!v.sick;v.lastBonusDay="";changed=true;
 }
 if(v.illnessRules!==ILLNESS_RULES_VERSION){
  expireNap(v,realNow);v.watch=sleepClock(v,realNow);v.criticalSince=v.foodCriticalSince=0;v.sickNeglectMs=v.sick?ILLNESS_GRACE:0;
  v.illnessRules=ILLNESS_RULES_VERSION;changed=true;
 }
 if(v.tempoRules!==TEMPO_RULES_VERSION){
  settleLocal(v,realNow);
  const now=sleepClock(v,realNow),oldCleanAge=Math.max(0,now-v.cleanAt),oldCleanInterval=cleanTiming(v);
  v.fedAt=rescaledAt(now,v.fedAt,timing(v,OLD_FOOD,MID_FOOD,PREV_FOOD,FOOD_INTERVAL),FOOD_INTERVAL);v.waterAt=rescaledAt(now,v.waterAt,timing(v,OLD_WATER,MID_WATER,PREV_WATER,WATER_INTERVAL),WATER_INTERVAL);
  v.playedAt=rescaledAt(now,v.playedAt,timing(v,OLD_FUN,MID_FUN,PREV_FUN,FUN_INTERVAL),FUN_INTERVAL);
  v.tempoRules=TEMPO_RULES_VERSION;
  const newCleanInterval=cleanTiming(v);
  v.cleanAt=rescaledAt(now,v.cleanAt,oldCleanInterval,newCleanInterval);
  if(oldCleanAge>=4*oldCleanInterval)v.cleanPenaltyOffset=(v.cleanPenaltyOffset||0)+oldCleanAge-4*oldCleanInterval-(Math.max(0,now-v.cleanAt)-4*newCleanInterval);
  changed=true;
 }
 return settleLocal(v,realNow)||changed;
}
function advanceBathAndNeeds(v,realNow){
 const today=localDay(new Date(realNow));let changed=false;
 while(v.bathRuleDay&&today>v.bathRuleDay){
  if(v.missedBathDays>=MAX_MISSED_BATHS&&v.lastBathDay!==v.bathRuleDay){v.bathRuleDay=today;changed=true;break;}
  const midnight=new Date(v.bathRuleDay+"T00:00:00");midnight.setDate(midnight.getDate()+1);
  changed=advanceLocalNeeds(v,midnight.getTime())||changed;
  const now=sleepClock(v,midnight.getTime()),oldInterval=cleanTiming(v),oldAge=Math.max(0,now-v.cleanAt);
  v.missedBathDays=v.lastBathDay===v.bathRuleDay?0:Math.min(MAX_MISSED_BATHS,(Number(v.missedBathDays)||0)+1);
  const newInterval=cleanTiming(v);
  if(newInterval!==oldInterval){
   v.cleanAt=rescaledAt(now,v.cleanAt,oldInterval,newInterval);
   if(oldAge>=4*oldInterval)v.cleanPenaltyOffset=(v.cleanPenaltyOffset||0)+oldAge-4*oldInterval-(Math.max(0,now-v.cleanAt)-4*newInterval);
  }
  v.bathRuleDay=localDay(midnight);changed=true;
 }
 return advanceLocalNeeds(v,realNow)||changed;
}
function settleLocal(v,realNow){
 const today=localDay(new Date(realNow));let changed=false;
 if(!v.bathRuleDay){v.bathRuleDay=today;v.missedBathDays=0;changed=true;}
 if(!v.bonusDate){v.bonusDate=today;v.daySick=!!v.sick;changed=true;}
 if(today>v.bonusDate){
  const end=new Date(v.bonusDate+"T00:00:00");end.setDate(end.getDate()+1);
  changed=advanceBathAndNeeds(v,end.getTime())||changed;
  if(profile.rank&&(v.daySick||v.sick))profile.rank["rank_sick:"+v.bonusDate]=true;
  if(v.careMask===15&&!v.daySick&&!v.sick&&v.bonusDate>(v.lastBonusDay||"")){growLocal(v,50);v.lastBonusDay=v.bonusDate;}
  v.bonusDate=today;v.careMask=0;v.daySick=!!v.sick;changed=true;
 }
 return advanceBathAndNeeds(v,realNow)||changed;
}
function localPet(total=Object.values(profile.days).reduce((a,b)=>a+b,0),realNow=Date.now()){
 const breed=profile.breed||"",petReady=validBreed(breed),petWalked=petReady?Math.max(0,total-(profile.petBase||0)):0,petSpent=profile.petSpent||0;
 const result={breed,petReady,petWalked,petSpent,petSleepFrom:profile.sleepFrom??-1,petSleepTo:profile.sleepTo??-1,petAvailable:Math.max(0,petWalked-UNLOCK-petSpent),petStage:0,lastCare:profile.lastCare||""};
 if(!petReady||petWalked<UNLOCK)return result;
 let v=profile.vitals,changed=false;
 if(!v||!Number.isFinite(v.cleanAt)||v.cleanAt<=0){
  const development=Math.min(600,petSpent);
  v={fedAt:realNow,waterAt:realNow,playedAt:realNow,cleanAt:realNow,watch:realNow,sleepStarted:0,sleepOffset:0,nap:false,sick:false,ticks:0,lost:0,development,stage:1+Math.min(STAGE_COUNT-1,Math.floor(development/STAGE_COST)),rules:RULES_VERSION,illnessRules:ILLNESS_RULES_VERSION,tempoRules:TEMPO_RULES_VERSION,cleanPenaltyOffset:0,criticalSince:0,sickNeglectMs:0,bonusDate:localDay(new Date(realNow)),careMask:0,daySick:false,lastBonusDay:""};
  if(validSchedule(profile.sleepFrom,profile.sleepTo))configureSleep(v,profile.sleepFrom,profile.sleepTo,realNow);
  profile.vitals=v;changed=true;
 }
 if(advanceLocal(v,realNow)||changed)persist();
 const now=sleepClock(v,realNow),elapsed=at=>Math.max(0,now-at),pct=(at,interval)=>100-Math.min(100,Math.floor(elapsed(at)/(interval/20)));
 return {...result,petNightLocked:nightLocked(v),petMedicineCost:medicineCostLocal(v,now),petSick:!!v.sick,petSleeping:!!v.sleepStarted,petNapping:!!v.nap,petStage:v.stage,petDevelopment:v.development,petFood:pct(v.fedAt,FOOD_INTERVAL),petWater:pct(v.waterAt,WATER_INTERVAL),
  petFun:pct(v.playedAt,FUN_INTERVAL),petClean:pct(v.cleanAt,cleanTiming(v)),petDirt:Math.max(0,Math.min(3,Math.floor(elapsed(v.cleanAt)/cleanTiming(v))-1)),petBathedToday:bathedToday(v,realNow),petCleanRate:cleanRate(v),
  petLost:v.lost,petBonusDay:v.lastBonusDay||"",petCareMask:v.careMask||0,petDaySick:!!v.daySick};
}
function renderNeeds(p){
 const need=(name,n)=>{
  const value=Math.max(0,Math.min(100,Number(n??100)));
  text(name+"Value",value+"%");$(name+"Bar").value=value;
  const threshold=name==="fun"?20:ILLNESS_THRESHOLD;
  $(name+"Need").classList.toggle("warn",value<=60&&value>threshold);
  $(name+"Need").classList.toggle("critical",value<=threshold);
  return value;
 };
 const food=need("food",p.petFood),water=need("water",p.petWater),fun=need("fun",p.petFun),clean=need("clean",p.petClean);
 const dirt=Math.max(0,Number(p.petDirt)||0),sick=!!p.petSick,sleeping=!!p.petSleeping,napping=!!p.petNapping;
 const critical=clean<=20;
 $("petHabitat").classList.toggle("dirty",dirt>0);$("petHabitat").classList.toggle("critical-dirt",critical);
 $("petHabitat").classList.toggle("sick",sick);
 const neglected=Math.min(food,water,clean)<=ILLNESS_THRESHOLD,unhappy=Math.min(food,water,fun,clean)<=40;
 hide("sickBadge",!sick&&!unhappy);
 text("sickBadge",sick?"🤒 Chory":neglected?"⚠ Zaniedbany":"Niezadowolony");
 $("sickBadge").classList.toggle("unhappy",!sick&&!neglected);
 $("petHabitat").classList.toggle("sleeping",sleeping);$("petHabitat").classList.toggle("napping",napping);
 const hasSchedule=validSchedule(p.petSleepFrom,p.petSleepTo),locked=!!p.petNightLocked;
 hide("sleepBadge",!sleeping);hide("sleepZzz",!sleeping);
 text("sleepBadge",napping?"💤 Drzemka · 50%":locked?"🌙 Śpi do "+formatClock(p.petSleepTo):"🌙 Śpi · 20× wolniej");hide("napPet",sleeping);
 $("sleepPet").setAttribute("aria-pressed",String(sleeping));$("sleepPet").setAttribute("aria-label",locked?"Pupil śpi do "+formatClock(p.petSleepTo):sleeping?"Obudź pupila":hasSchedule?"Sen od "+formatClock(p.petSleepFrom):"Uśpij pupila");
 $("sleepPet").disabled=locked||(hasSchedule&&!sleeping);
 text("sleepLabel",locked?"Śpi":sleeping?"Obudź":"Sen");text("sleepIcon",sleeping&&!locked?"☀️":"🌙");
 text("sleepDetail",locked?"Do "+formatClock(p.petSleepTo):hasSchedule&&!sleeping?"Od "+formatClock(p.petSleepFrom):"Darmowe");
 const med=medicineCost(p),medButton=$("medicinePet");
 text("medicineCost",med>=10000?String(med):med+" kr.");medButton.classList.toggle("long-medicine-cost",med>=10000);medButton.disabled=sleeping||!sick||Number(p.petAvailable)<med;medButton.classList.toggle("medicine-urgent",sick);
 medButton.setAttribute("aria-label","Podaj lekarstwo ("+med+" kroków)");medButton.title="Koszt leczenia: "+med+" kroków";
 hide("dirtScene",dirt===0);hide("extraDirt",dirt<2);hide("flyDirt",dirt<3);
 $("waterBowl").classList.toggle("mid-water",water>40&&water<=80);$("waterBowl").classList.toggle("low-water",water>0&&water<=40);$("waterBowl").classList.toggle("empty-water",water===0);
 $("cleanPet").disabled=sleeping||clean>CARE_THRESHOLD;$("cleanPet").classList.toggle("clean-urgent",dirt>0);const bath=$("bathPet"),bathed=!!p.petBathedToday,rate=Number(p.petCleanRate)||100;
 bath.disabled=sleeping||bathed;bath.classList.toggle("bath-done",bathed);
 text("bathLabel",bathed?"Gotowe ✓":rate>100?"+"+(rate-100)+"% zużycia":"1× dziennie");
 bath.title=bathed?"Kąpiel wykonana dzisiaj":"Kąpiel przywróci czystość i normalne tempo jej utraty";
 bath.setAttribute("aria-label",bathed?"Kąpiel wykonana dzisiaj":"Wykąp pupila, raz dziennie");
 document.querySelector(".goal-box").classList.toggle("penalty",critical||sick);
}
function stepWords(n){const k=n%10,h=n%100;return fmt.format(n)+" "+(n===1?"krok":k>=2&&k<=4&&!(h>=12&&h<=14)?"kroki":"kroków")}
const PLAY_PREVIEW_MS=4000;
let playPreviewUntil=0,playPreviewTimer=null;
function clearPlayPreview(){clearTimeout(playPreviewTimer);playPreviewTimer=null;playPreviewUntil=0;}
function startPlayPreview(){
 clearPlayPreview();
 playPreviewUntil=Date.now()+PLAY_PREVIEW_MS;
 playPreviewTimer=setTimeout(()=>{
  clearPlayPreview();lastNativeJson="";render();
 },PLAY_PREVIEW_MS);
}
// Temporary background changes are purely presentational. They never alter pet data.
const ACTIVITY_SCENE_MS=4000;
let activityScene="",activitySceneUntil=0,activitySceneTimer=null;
function clearActivityScene(){
 clearTimeout(activitySceneTimer);activitySceneTimer=null;activityScene="";activitySceneUntil=0;
}
function startActivityScene(scene){
 clearActivityScene();activityScene=scene;activitySceneUntil=Date.now()+ACTIVITY_SCENE_MS;
 activitySceneTimer=setTimeout(()=>{clearActivityScene();lastNativeJson="";render();},ACTIVITY_SCENE_MS);
}
// A successful medicine action has its own four-second visual, with priority
// over all other presentation states. It never changes the saved pet state.
const TREATMENT_PREVIEW_MS=4000;
let treatmentPreviewUntil=0,treatmentPreviewTimer=null;
function clearTreatmentPreview(){
 clearTimeout(treatmentPreviewTimer);treatmentPreviewTimer=null;treatmentPreviewUntil=0;
}
function startTreatmentPreview(){
 clearPlayPreview();clearActivityScene();clearTreatmentPreview();
 treatmentPreviewUntil=Date.now()+TREATMENT_PREVIEW_MS;
 treatmentPreviewTimer=setTimeout(()=>{clearTreatmentPreview();lastNativeJson="";render();},TREATMENT_PREVIEW_MS);
}
function afterCareSuccess(action){
 if(action==="medicine"){startTreatmentPreview();return;}
 // Other actions still apply to the pet while the treatment photo is visible.
 // They must not interrupt or replace those four seconds.
 if(Date.now()<treatmentPreviewUntil)return;
 if(action==="bath"){clearPlayPreview();startActivityScene("bath");}
 else if(action==="play"){clearActivityScene();startPlayPreview();}
 else if(action==="sleep"||action==="nap"||action==="wake"){clearPlayPreview();clearActivityScene();}
 else if(Date.now()>=playPreviewUntil){
  const scene={feed:"kitchen",water:"kitchen",clean:"living",bath:"bath"}[action];
  if(scene)startActivityScene(scene);
 }
}
function selectHabitat(p,asleep,playing,treating){
 const scene=treating?"recovery":asleep?(p.petNapping?"nap":"night"):p.petSick?"recovery":playing?"garden":
  Date.now()<activitySceneUntil?activityScene:"living";
 if($("petHabitat").dataset.scene!==scene)$("petHabitat").dataset.scene=scene;
 hide("bathFoam",scene!=="bath");
}
let healthPreloadStage="",healthPreloadImages=[];
function petPhotoPath(breed,stage,suffix=""){
 return "./assets/"+BREEDS[breed].file+"-"+stage+(suffix?"-"+suffix:"")+".webp";
}
function preloadHealthPhotos(breed,stage){
 const key=breed+":"+stage;
 if(healthPreloadStage===key)return;
 healthPreloadStage=key;
 // A breed with only awake and asleep sources must not request missing art.
 const suffixes=BREEDS[breed].playPhotos?["chory","leczenie","sen","zabawa"]:["chory","leczenie","sen"];
 healthPreloadImages=suffixes.map(suffix=>{
  const img=new Image();img.src=petPhotoPath(breed,stage,suffix);return img;
 });
}
// Decode the lightweight local backgrounds before first use, without any network.
const sceneImages=new Map(),wideScenes=matchMedia("(max-height:650px), (min-width:650px)");
function preloadScenes(){
 for(const name of ["living","garden","kitchen","night","nap","recovery"]){
  const path="./assets/scene-"+name+(wideScenes.matches?"-wide":"")+".webp";
  if(!sceneImages.has(path)){const img=new Image();img.src=path;sceneImages.set(path,img);}
 }
}
preloadScenes();wideScenes.addEventListener("change",preloadScenes);
let lastBonusShown=null;
function renderPet(p){
 window.KrokoAds?.sync(p);
 const chosen=validBreed(p.breed);
 hide("bonusSettings",!chosen||!p.petStage);hide("sleepSettings",!chosen);hide("resetSection",!chosen);updateSleepSettings(p);
 hide("breedPicker",chosen);hide("petJourney",!chosen);hide("careBalance",true);$("stepsCard").classList.remove("with-care");if(!chosen){clearPlayPreview();clearActivityScene();clearTreatmentPreview();return;}
 const breed=BREEDS[p.breed];text("petBreedName",breed.name);text("petAwaitTitle",p.breed==="cat"?"Twój kociak czeka":"Twój szczeniak czeka");
 const stage=Math.max(0,Math.min(STAGE_COUNT,Number(p.petStage)||0)),ready=!!p.petReady;
 const walked=Math.max(0,Number(p.petWalked)||0),spent=Math.max(0,Number(p.petSpent)||0);
 hide("petLocked",stage>0);hide("petPhoto",stage===0);hide("carePanel",stage===0);hide("needsPanel",stage===0);hide("habitatCare",stage===0);if(stage===0){clearPlayPreview();clearActivityScene();clearTreatmentPreview();$("petHabitat").dataset.scene="living";hide("bathFoam",true);hide("sickBadge",true);hide("sleepBadge",true);hide("sleepZzz",true);hide("napPet",true);$("petHabitat").classList.remove("sick","dirty","critical-dirt","sleeping","napping");document.querySelector(".goal-box").classList.remove("penalty");}
 text("stageLabel",stage===0?"Oczekuje":"Etap "+stage+" / "+STAGE_COUNT);
 hide("careBalance",stage===0);$("stepsCard").classList.toggle("with-care",stage>0);hide("goalHelp",stage>0);
 let goal=0;
 if(stage===0){
  goal=ready?Math.min(walked,UNLOCK):0;
  text("goalTitle",p.breed==="cat"?"Zdobycie kociaka":"Zdobycie szczeniaka");
  text("goalHelp",ready?"Pozostało "+stepWords(UNLOCK-goal)+".":"Włącz licznik i poczekaj na odczyt.");
 }else{
  const asleep=!!(p.petSleeping||p.petNapping),sick=!!p.petSick;
  const treating=Date.now()<treatmentPreviewUntil;
  if(asleep||sick||treating){if(playPreviewUntil)clearPlayPreview();if(activitySceneUntil)clearActivityScene();}
  const playing=!asleep&&!sick&&!treating&&Date.now()<playPreviewUntil;
  selectHabitat(p,asleep,playing,treating);
  preloadHealthPhotos(p.breed,stage);
  // Illness keeps its own photo until cured, even if the pet rests or is cared for.
  // Sleeping and play photos never obscure illness or the treatment preview.
  const photoState=treating?"leczenie":sick?"chory":asleep?"sen":playing?"zabawa":"";
  // For schnauzer play only, retain its correct age until the separate play pack is supplied.
  const assetState=photoState==="zabawa"&&!breed.playPhotos?"":photoState;
  const path=petPhotoPath(p.breed,stage,assetState),img=$("petPhoto");
  if(img.getAttribute("src")!==path)img.setAttribute("src",path);
  img.dataset.stage=String(stage);img.dataset.resting=String(asleep);img.dataset.playing=String(playing);
  img.dataset.photoState=photoState||"normalny";img.dataset.photoAsset=assetState||"normalny";img.dataset.breed=p.breed;
  img.alt=breed.age[stage]+(treating?" – otrzymuje lek":sick?" – chory":asleep?" – śpi":playing?" – bawi się":"");
  const target=Math.min(MAX_DEV,stage*STAGE_COST),points=Math.max(0,Math.min(MAX_DEV,Number(p.petDevelopment??spent)||0));
  goal=Math.min(target,points);
  text("goalTitle",p.petSick?"Rozwój wstrzymany":stage===STAGE_COUNT?"Utrzymanie rozwoju":"Punkty rozwoju");
  text("goalHelp",stage===STAGE_COUNT&&points>=MAX_DEV?"Pupil jest seniorem. Dbaj o jego potrzeby.":"Do "+(stage===STAGE_COUNT?"pełnego rozwoju":"następnego etapu")+": "+fmt.format(target-goal)+" pkt.");
  renderNeeds(p);
  const careCount=[1,2,4,8].filter(bit=>(Number(p.petCareMask)||0)&bit).length;
  text("bonusStatus",p.petDaySick?"Dziś premia niedostępna (choroba).":careCount===4?"Dziś wykonano 4/4 czynności. Premia po północy.":"Dziś wykonano "+careCount+"/4 czynności.");
  if(p.petBonusDay&&p.petBonusDay!==lastBonusShown){if(lastBonusShown!==null||p.petBonusDay===localDay(new Date(Date.now()-86400000)))showCareMessage("Premia za dobrą opiekę!");lastBonusShown=p.petBonusDay;}else if(lastBonusShown===null)lastBonusShown="";

  const balance=Math.max(0,Number(p.petAvailable)||0);counter("careAvailable",balance);
  renderPaidCare(p,"feed");renderPaidCare(p,"water");renderPaidCare(p,"play");
 }
 const bar=$("goalBar");bar.max=stage===0?UNLOCK:Math.min(MAX_DEV,stage*STAGE_COST);bar.value=goal;
 text("goalCount",fmt.format(goal)+" / "+fmt.format(bar.max));
}
function chooseBreed(selected){
 if(!validBreed(selected)||validBreed(native?nativeState?.breed:profile.breed))return;
 text("breedError","");
 const from=parseClock($("chooseSleepFrom").value),to=parseClock($("chooseSleepTo").value);
 if(!validSchedule(from,to)){text("breedError","Sen musi trwać minimum 8 godzin.");return;}
 if(native){
  try{if(!(typeof native.choosePetScheduled==="function"?native.choosePetScheduled(selected,from,to):native.choosePet(selected))){text("breedError","Nie udało się wybrać pupila.");return}
   lastNativeJson="";render();
  }catch{text("breedError","Nie udało się zapisać wyboru.");}
 }else{
  const old=profile;profile={...profile,breed:selected,sleepFrom:from,sleepTo:to,petBase:Object.values(profile.days).reduce((a,b)=>a+b,0),petSpent:0,lastCare:"",vitals:null};
  if(!persist()){profile=old;text("breedError","Nie udało się zapisać wyboru.");return}render();
 }
}
$("chooseBreed").onclick=()=>chooseBreed("dachshund");
$("chooseSchnaucer").onclick=()=>chooseBreed("schnauzer");
$("chooseCat").onclick=()=>chooseBreed("cat");
function proportionalAction(action){return action==="feed"||action==="water"||action==="play"}
function needFor(p,action){return Number((action==="feed"?p.petFood:action==="water"?p.petWater:p.petFun)??100)}
function refillAmount(p,action){
 if(!p||!p.petStage||p.petSleeping||!proportionalAction(action))return 0;
 const need=needFor(p,action);
 if(need>CARE_THRESHOLD)return 0;
 return Math.max(0,Math.min(100-need,Math.floor((Number(p.petAvailable)||0)/STEPS_PER_PERCENT)));
}
function renderPaidCare(p,action){
 const amount=refillAmount(p,action),need=needFor(p,action),button=$(action+"Pet");
 const cost=amount?amount*STEPS_PER_PERCENT:need<=CARE_THRESHOLD?Math.max(STEPS_PER_PERCENT,(100-need)*STEPS_PER_PERCENT):0;
 button.disabled=amount===0;
 text(action+"Cost",cost?cost+" kr.":"—");
 const label={feed:"Karmienie",water:"Pojenie",play:"Zabawa"}[action];
 button.setAttribute("aria-label",amount?label+": +"+amount+"%, "+cost+" kroków":label+" – niedostępne");
 button.title=amount?label+": "+cost+" kroków, +"+amount+"%":need>CARE_THRESHOLD?"Dostępne od 90%":"Potrzeba co najmniej 10 kroków";
}
function restoredAt(now,at,interval,amount){
 const tick=interval/20,missing=Math.min(100,Math.floor(Math.max(0,now-at)/tick));
 const restored=Math.max(0,Math.min(missing,amount));
 return restored===0?at:restored===missing?now:Math.max(at,now-100*tick)+restored*tick;
}
function careFeedback(action,amount=0,cost=0){
 if(action==="medicine"&&cost>0)return "Wyleczono! · "+cost+" kr.";
 if(proportionalAction(action)&&amount>0)return ({feed:"Karmienie",water:"Pojenie",play:"Zabawa"}[action])+": +"+amount+"% · "+(amount*STEPS_PER_PERCENT)+" kr.";
 return {feed:"Nakarmiony!",water:"Napojony!",play:"Czas zabawy!",clean:"Posprzątane!",bath:"Kąpiel zakończona! · Czystość 100%",medicine:"Pupil wyleczony!",sleep:"Dobranoc!",nap:"Drzemka na 2 godziny!",wake:"Dzień dobry!"}[action]||""
}
function carePet(action){
 const proportional=proportionalAction(action);
 if(native){
  try{
   const before=Number(nativeState?.petSpent)||0;
   if(!native.carePet(action)){
    lastNativeJson="";render();
    const minimum=proportional?STEPS_PER_PERCENT:action==="medicine"?medicineCost(nativeState):0;
    showCareMessage(action==="sleep"||action==="nap"||action==="wake"?"Nie udało się zmienić stanu snu.":minimum&&Number(nativeState?.petAvailable)<minimum?"Potrzeba "+minimum+" kroków.":action==="medicine"?"Lek jest niedostępny.":action==="bath"?"Kąpiel dostępna raz dziennie.":"Opieka dostępna od 90%.");
    return;
   }
   afterCareSuccess(action);lastNativeJson="";render();
   const amount=proportional?Math.max(0,((Number(nativeState?.petSpent)||0)-before)/STEPS_PER_PERCENT):0;
   showCareMessage(careFeedback(action,amount,Math.max(0,(Number(nativeState?.petSpent)||0)-before)));
  }catch{showCareMessage("Nie udało się zapisać opieki.")}
 }else{
  const realNow=Date.now(),p=localPet(undefined,realNow),minimum=proportional?STEPS_PER_PERCENT:action==="medicine"?medicineCost(p):0;
  if(p.petNightLocked&&action==="wake"){showCareMessage("Pupil śpi do "+formatClock(p.petSleepTo)+".");return;}
  if(action==="sleep"&&validSchedule(p.petSleepFrom,p.petSleepTo))return;
  if(p.petSleeping&&action!=="wake"){showCareMessage("Najpierw obudź pupila.");return;}
  if(action==="wake"&&!p.petSleeping)return;
  if(action==="medicine"&&!p.petSick){showCareMessage("Pupil jest zdrowy.");return;}
  if(p.petStage<1)return;
  if(action==="bath"&&p.petBathedToday){showCareMessage("Kąpiel wykonana dzisiaj.");return;}
  if(minimum&&p.petAvailable<minimum){showCareMessage("Potrzeba "+minimum+" kroków.");return;}
  const needs={feed:p.petFood,play:p.petFun,water:p.petWater,clean:p.petClean};
  if(Object.prototype.hasOwnProperty.call(needs,action)&&Number(needs[action]??100)>CARE_THRESHOLD){showCareMessage("Opieka dostępna od 90%.");return;}
  const amount=proportional?refillAmount(p,action):0;
  if(proportional&&!amount)return;
  const old=profile,v={...profile.vitals},now=sleepClock(v,realNow);
  let bit=0;
  if(action==="sleep"||action==="nap"){v.sleepStarted=realNow;v.nap=action==="nap";}else if(action==="wake")wakeLocal(v,realNow);
  else if(action==="feed"){
   v.fedAt=restoredAt(now,v.fedAt,FOOD_INTERVAL,amount);bit=1;
  }else if(action==="play"){v.playedAt=restoredAt(now,v.playedAt,FUN_INTERVAL,amount);bit=2;}else if(action==="water"){v.waterAt=restoredAt(now,v.waterAt,WATER_INTERVAL,amount);bit=4;}else if(action==="clean"||action==="bath"){if(action==="bath"){v.lastBathDay=localDay(new Date(realNow));v.missedBathDays=0;}else bit=8;v.cleanAt=now;v.ticks=0;v.lost=0;v.cleanPenaltyOffset=0;}else if(action==="medicine"){v.sick=false;v.watch=now;v.criticalSince=v.sickNeglectMs=0;}else return;
  updateLocalIllness(v,now);
  if(proportional&&!v.sick)growLocal(v,amount);
  if(v.bonusDate===localDay(new Date(realNow)))v.careMask=(v.careMask||0)|bit;
  const cost=proportional?amount*STEPS_PER_PERCENT:action==="medicine"?medicineCost(p):0;
  const rank={...profile.rank},day=localDay(new Date(realNow));
  if(bit){
   const key="rank_"+action+":"+day;
   rank[key]=Math.min(100,(rank[key]||0)+(proportional?amount:100-needs[action]));
  }
  profile={...profile,vitals:v,petSpent:p.petSpent+cost,lastCare:action,rank};
  if(!persist()){profile=old;showCareMessage("Nie udało się zapisać opieki.");return}afterCareSuccess(action);render();showCareMessage(careFeedback(action,amount,cost));
 }
}
$("feedPet").onclick=()=>carePet("feed");$("playPet").onclick=()=>carePet("play");
$("napPet").onclick=()=>carePet("nap");
$("sleepPet").onclick=()=>carePet($("sleepPet").getAttribute("aria-pressed")==="true"?"wake":"sleep");
$("medicinePet").onclick=()=>carePet("medicine");$("waterPet").onclick=()=>carePet("water");$("cleanPet").onclick=()=>carePet("clean");$("bathPet").onclick=()=>carePet("bath");
function recordLocalRank(pet){
 const r=profile.rank||(profile.rank={}),date=localDay(new Date(Date.now()));let changed=false;
 function put(key,val=true){if(r[key]!==val){r[key]=val;changed=true;}}
 if(!r.rank_start)put("rank_start",date);
 if(!r.rank_id)put("rank_id",Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,"0")).join(""));
 if(pet.petStage){
  put("rank_adopted");put("rank_active:"+date);
  if(pet.petDaySick||pet.petSick)put("rank_sick:"+date);
  if(pet.petStage===STAGE_COUNT)put("rank_senior:"+pet.breed);
 }
 return changed;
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
 if(next!=="paused")autoResume=false;
 gen++;window.removeEventListener("devicemotion",onMotion);if(watchdog)clearInterval(watchdog);watchdog=null;
 if(releaseLock){releaseLock();releaseLock=null}
 releaseWake();detector.reset();firstSample=false;state=next;statusMessage=message;render();
}
async function startMeasurement(automatic=false){
 if(!validNick(profile.nick)||state==="permission"||isMeasuring()||!canMeasure()||document.hidden)return;
 if(automatic&&(!autoResume||!motionGranted))return;
 const epoch=++gen;state="permission";statusMessage="";render();
 try{
  if(!automatic&&typeof DeviceMotionEvent.requestPermission==="function"){
   const permission=await DeviceMotionEvent.requestPermission();
   if(epoch!==gen)return;
   if(permission!=="granted"){motionGranted=false;stopMeasurement("error","Nie udzielono zgody na dostęp do czujnika ruchu. Sprawdź ustawienia Safari/przeglądarki.");return}
  }
  if(epoch!==gen)return;
  motionGranted=true;autoResume=true;
  if(document.hidden){stopMeasurement("paused","Pomiar wymaga widocznej gry.");return}
  const gotLock=await acquireTabLock(epoch);
  if(epoch!==gen)return;
  if(!gotLock){stopMeasurement("error","Licznik jest już uruchomiony w innym oknie PWA. Zamknij tamten pomiar.");return}
  if(document.hidden){stopMeasurement("paused","Pomiar wymaga widocznej gry.");return}
  detector.reset();firstSample=false;lastSample=performance.now();state="waiting";
  window.addEventListener("devicemotion",onMotion,{passive:true});render();tryWake();
  watchdog=setInterval(()=>{
   if(!isMeasuring())return;
   if(document.hidden){stopMeasurement("paused","Gra została ukryta lub ekran wygaszony. Wznów pomiar po powrocie.");return}
   if(performance.now()-lastSample>8000){motionGranted=false;stopMeasurement("error","Brak danych z czujnika. Włącz licznik ponownie, zezwól na ruch i orientację lub sprawdź ustawienia Safari/przeglądarki.")}
  },700);
 }catch(e){if(epoch===gen)stopMeasurement("error","Nie udało się uzyskać dostępu do czujnika. Sprawdź ustawienia przeglądarki.")}
}
$("profileForm").onsubmit=e=>{
 e.preventDefault();const n=$("nick").value.trim();
 if(!validNick(n)){text("profileError","Nick musi mieć od 2 do 24 znaków.");return}
 if(native){try{if(!native.saveNick(n)){text("profileError","Nie udało się zapisać profilu.");return}text("profileError","");document.activeElement?.blur();render();return}catch{text("profileError","Nie udało się zapisać profilu.");return}}
 const old=profile;profile={nick:n,days:{}};
 if(!persist()){profile=old;text("profileError","Brak dostępu do pamięci lokalnej. Otwórz aplikację w zwykłej przeglądarce.");return}
 text("profileError","");document.activeElement?.blur();render();
};
$("tracking").onclick=()=>{if(native){if(!nativeState?.permitted)native.requestSteps();else if(nativeState.liveAvailable&&!nativeState.livePermitted)native.requestLive();else native.refreshSteps();return}if(isMeasuring())stopMeasurement();else startMeasurement()};
$("nativeSettings").onclick=()=>{try{native?.openHealthSettings()}catch{}};
$("nativePrivacy").onclick=()=>{try{native?.privacy()}catch{}};
$("wakeScreen").onchange=()=>{$("wakeScreen").checked?tryWake():releaseWake()};
const settingsDialog=$("settingsDialog"),resetDialog=$("resetDialog");
function updateSleepSettings(p){
 const locked=!!p.petNightLocked,active=validSchedule(p.petSleepFrom,p.petSleepTo);
 $("sleepFrom").disabled=locked;$("sleepTo").disabled=locked;$("saveSleep").disabled=locked;
 text("sleepScheduleStatus",locked?"Zmiana po pobudce o "+formatClock(p.petSleepTo)+".":active?"Codziennie "+formatClock(p.petSleepFrom)+"–"+formatClock(p.petSleepTo)+" · "+durationLabel(p.petSleepFrom,p.petSleepTo):"Ustaw godziny automatycznego snu.");
}
function fillSleepSettings(){
 const p=native?nativeState||{}:localPet();
 const active=validSchedule(p.petSleepFrom,p.petSleepTo);
 $("sleepFrom").value=formatClock(active?p.petSleepFrom:1200);$("sleepTo").value=formatClock(active?p.petSleepTo:300);
 text("sleepScheduleError","");updateSleepSettings(p);
}
$("sleepForm").addEventListener("submit",e=>{
 e.preventDefault();const from=parseClock($("sleepFrom").value),to=parseClock($("sleepTo").value);
 if(!validSchedule(from,to)){text("sleepScheduleError","Sen musi trwać minimum 8 godzin.");return;}
 let ok=false;
 if(native){try{ok=typeof native.setSleepSchedule==="function"&&native.setSleepSchedule(from,to);}catch{}}
 else{
  const now=Date.now(),p=localPet(undefined,now),old=profile;
  if(validBreed(profile.breed)&&!p.petNightLocked){
   const v=profile.vitals?{...profile.vitals}:null;
   if(!v||configureSleep(v,from,to,now)){profile={...profile,sleepFrom:from,sleepTo:to,vitals:v};ok=persist();if(!ok)profile=old;}
  }
 }
 if(!ok){text("sleepScheduleError","Nie można zmienić snu w tej chwili.");return;}
 lastNativeJson="";render();text("sleepScheduleError","Zapisano godziny snu.");fillSleepSettings();text("sleepScheduleError","Zapisano godziny snu.");
});
function closeSettings(){if(resetDialog.open)resetDialog.close();if(settingsDialog.open)settingsDialog.close();editing=false}
function resetPetPresentation(){hide("sleepZzz",true);
 clearPlayPreview();clearActivityScene();clearTreatmentPreview();
 clearTimeout(careToast);careToast=null;text("careMessage","");
 lastBonusShown=null;healthPreloadStage="";healthPreloadImages=[];
 text("breedError","");lastNativeJson="";
}
$("restartGame").onclick=()=>{
 if(!settingsDialog.open||resetDialog.open)return;
 text("resetError","");$("confirmReset").disabled=false;
 resetDialog.showModal();$("cancelReset").focus();
};
$("cancelReset").onclick=()=>resetDialog.close();
$("confirmReset").onclick=()=>{
 if(!resetDialog.open)return;
 const button=$("confirmReset");button.disabled=true;text("resetError","");
 let ok=false;
 if(native){
  try{ok=!!native.resetPet();}catch{}
 }else{
  const old=profile,latest=loadProfile();
  const source=validNick(latest.nick)&&!storageBroken?latest:profile;
  profile={...source,breed:"",sleepFrom:-1,sleepTo:-1,petBase:0,petSpent:0,lastCare:"",vitals:null};
  ok=persist();if(!ok)profile=old;
 }
 if(!ok){text("resetError","Nie udało się rozpocząć nowej gry. Spróbuj ponownie.");button.disabled=false;return;}
 resetPetPresentation();closeSettings();render();
 $("chooseBreed").focus({preventScroll:true});
};
$("editNick").onclick=()=>{
 if(settingsDialog.open){closeSettings();return}
 editing=true;$("newNick").value=native?nativeState?.nick||"":profile.nick;text("editError","");syncSettingsAction();fillSleepSettings();settingsDialog.showModal();$("cancelEdit").focus();
};
$("cancelEdit").onclick=closeSettings;
settingsDialog.addEventListener("close",()=>{if(resetDialog.open)resetDialog.close();editing=false});
$("editForm").onsubmit=e=>{
 e.preventDefault();const n=$("newNick").value.trim();
 if(!validNick(n)){text("editError","Nick musi mieć od 2 do 24 znaków.");return}
 if(native){try{if(!native.saveNick(n)){text("editError","Nie udało się zapisać nicku.");return}text("editError","");document.activeElement?.blur();closeSettings();render();return}catch{text("editError","Nie udało się zapisać nicku.");return}}
 const old=profile.nick;profile.nick=n;
 if(!persist()){profile.nick=old;text("editError","Nie udało się zapisać nicku.");return}
 text("editError","");document.activeElement?.blur();closeSettings();render();
};
window.addEventListener("storage",e=>{if(!native&&e.key===KEY){profile=loadProfile();if(!validNick(profile.nick))stopMeasurement();window.KrokoShop?.reload();render()}});
function returnToVisibleGame(){
 if(document.hidden)return;
 if(!storageBroken)profile=loadProfile();
 render();
 if(state==="paused"&&autoResume&&motionGranted)startMeasurement(true);
}
document.addEventListener("visibilitychange",()=>{
 if(native){if(!document.hidden){native.refreshSteps();render()}return}
 // A permission sheet may briefly hide the page; let its initiating click resolve.
 if(document.hidden&&isMeasuring())stopMeasurement("paused","Pomiar zatrzymany na czas ukrycia gry. Wznowienie po powrocie.");
 else if(!document.hidden)returnToVisibleGame();
});
window.addEventListener("pagehide",()=>{if(isMeasuring()||state==="permission")stopMeasurement("paused","Pomiar zatrzymany przy opuszczeniu gry.")});
window.addEventListener("pageshow",()=>{if(!native&&state==="paused")returnToVisibleGame()});
window.addEventListener("beforeinstallprompt",event=>{event.preventDefault();installPrompt=event;hide("install",false)});
$("install").onclick=async()=>{if(installPrompt){await installPrompt.prompt();installPrompt=null;hide("install",true)}};
if(!native&&"serviceWorker" in navigator&&location.protocol!=="file:")navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"}).catch(()=>{});
render();
setInterval(()=>{if(!document.hidden)render()},native?300:1500);
