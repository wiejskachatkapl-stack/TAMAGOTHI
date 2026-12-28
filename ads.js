"use strict";
// Offline house promotions for testing. A future real rewarded-ad integration
// must call grantReward from its earned-reward callback, not this timer.
(()=>{
 const DURATION=15000,REWARD=50;
 const CAMPAIGNS=[
  {id:"typer",category:"GRA SPORTOWA",name:"Typer",description:"Typuj wyniki piłkarskich spotkań i rywalizuj z innymi graczami."},
  {id:"kuchnja",category:"GRA KULINARNA",name:"KuchnJa",description:"Zbieraj składniki i odkrywaj kulinarne wyzwania w grze KuchnJa."},
  {id:"cookbook",category:"KSIĄŻKA KUCHARSKA",name:"KuchnJa",description:"Odkryj pomysły na domowe potrawy w książce kucharskiej KuchnJa."},
  {id:"asian",category:"KSIĄŻKA KUCHARSKA",name:"Kuchnia azjatycka",description:"Poznaj inspirujące smaki Azji i przepisy na wyjątkowe potrawy."}
 ];
 const NEEDS=[
  {action:"feed",label:"🥣 Karmienie",key:"petFood",field:"fedAt",interval:()=>FOOD_INTERVAL},
  {action:"water",label:"💧 Pojenie",key:"petWater",field:"waterAt",interval:()=>WATER_INTERVAL},
  {action:"play",label:"🎾 Zabawa",key:"petFun",field:"playedAt",interval:()=>FUN_INTERVAL},
  {action:"clean",label:"🧹 Czystość",key:"petClean",field:"cleanAt",interval:v=>cleanTiming(v)}
 ];
 const dialog=$("adDialog");
 let mode="idle",selected=null,breed="",elapsed=0,last=0,timer=null,nextCampaign=0,claiming=false;
 try{const saved=Number(localStorage.getItem("krokozoo_promo_next"));if(Number.isInteger(saved)&&saved>=0)nextCampaign=saved%CAMPAIGNS.length}catch{}
 function current(refresh=false){
  if(native){
   if(refresh){lastNativeJson="";render();}
   return nativeState||{};
  }
  return localPet();
 }
 function value(p,need){return Math.max(0,Math.min(100,Math.trunc(Number(p[need.key]??100)||0)))}
 function available(p){return validBreed(p.breed)&&p.petStage>0&&!p.petSleeping&&!p.petNapping}
 function valid(p,need){return available(p)&&value(p,need)<100}
 function refreshButton(p){
  $("openAd").disabled=!available(p)||!NEEDS.some(n=>valid(p,n));
 }
 function drawChoices(){
  const p=current(true),list=$("adNeeds");
  list.replaceChildren();
  for(const need of NEEDS){
   const n=value(p,need),b=document.createElement("button");b.type="button";b.className="ad-need";b.disabled=!valid(p,need);
   const name=document.createElement("strong"),status=document.createElement("span");
   name.textContent=need.label;status.textContent=n+"% → "+Math.min(100,n+REWARD)+"%";
   b.append(name,status);b.onclick=()=>begin(need);list.append(b);
  }
  text("adFeedback",available(p)?"":"Opieka jest niedostępna podczas snu.");
 }
 function reset(){
  clearInterval(timer);timer=null;mode="idle";selected=null;breed="";elapsed=0;last=0;claiming=false;
 }
 function choose(){
  mode="choose";hide("adChoose",false);hide("adWatch",true);text("adFeedback","");drawChoices();
 }
 function begin(need){
  if(mode!=="choose")return;
  const p=current(true);if(!valid(p,need)){drawChoices();return}
  selected=need;breed=p.breed;elapsed=0;mode="watch";claiming=false;
  const ad=CAMPAIGNS[nextCampaign];nextCampaign=(nextCampaign+1)%CAMPAIGNS.length;
  try{localStorage.setItem("krokozoo_promo_next",String(nextCampaign))}catch{}
  $("adCreative").dataset.campaign=ad.id;text("adCategory",ad.category);text("adName",ad.name);text("adText",ad.description);
  text("adRewardText",need.label+" · +"+Math.min(REWARD,100-value(p,need))+" pkt proc.");
  hide("adChoose",true);hide("adWatch",false);$("adClaim").disabled=true;
  text("adClaim","Odbierz nagrodę");$("adProgress").max=DURATION/1000;$("adProgress").value=0;
  text("adCountdown","Obejrzyj promocję");text("adSeconds",DURATION/1000+" s");text("adFeedback","");
  last=performance.now();timer=setInterval(tick,200);
 }
 function tick(){
  if(!dialog.open||mode!=="watch")return;
  const now=performance.now(),delta=Math.max(0,Math.min(500,now-last));last=now;
  if(document.hidden)return;
  elapsed=Math.min(DURATION,elapsed+delta);
  $("adProgress").value=elapsed/1000;text("adSeconds",Math.ceil((DURATION-elapsed)/1000)+" s");
  if(elapsed>=DURATION){
   clearInterval(timer);timer=null;mode="ready";$("adClaim").disabled=false;text("adCountdown","Nagroda gotowa");text("adSeconds","✓");
  }
 }
 function grantReward(need,p){
  if(native){
   // The native store validates need, awake state and 100% cap again.
   return !!native.carePet(":"+need.action);
  }
  const real=Date.now(),fresh=localPet(undefined,real);
  if(!valid(fresh,need)||fresh.breed!==breed)return false;
  const old=profile,v={...profile.vitals},clock=sleepClock(v,real);
  v[need.field]=restoredAt(clock,v[need.field],need.interval(v),REWARD);
  if(need.action==="clean"){v.ticks=0;v.lost=0;v.cleanPenaltyOffset=0;}
  updateLocalIllness(v,clock);
  profile={...profile,vitals:v};
  if(!persist()){profile=old;return false;}
  return true;
 }
 function claim(){
  if(mode!=="ready"||claiming||!selected||elapsed<DURATION)return;
  claiming=true;mode="claim";$("adClaim").disabled=true;
  const p=current(true),need=selected;
  if(!valid(p,need)||p.breed!==breed){
   mode="done";text("adFeedback","Pupil śpi, zmienił się lub potrzeba jest już pełna. Nagroda niedostępna.");return;
  }
  const before=value(p,need);
  let ok=false;
  try{ok=grantReward(need,p)}catch{}
  if(!ok){mode="done";text("adFeedback","Nie udało się zapisać nagrody.");return}
  if(need.action==="play")afterCareSuccess("play");
  lastNativeJson="";render();
  const after=value(current(),need);
  mode="done";text("adCountdown","Nagroda odebrana");text("adSeconds","✓");
  text("adRewardText",need.label+" · "+before+"% → "+after+"%");
  text("adClaim","Nagroda odebrana");text("adFeedback","");
  showCareMessage(need.label+" "+before+"% → "+after+"% · bez kosztu kroków");
 }
 $("openAd").onclick=()=>{if(dialog.open)return;reset();dialog.showModal();dialog.scrollTop=0;choose();};
 $("adClose").onclick=()=>dialog.close();
 $("adClaim").onclick=claim;
 dialog.addEventListener("close",()=>{reset();$("openAd").focus({preventScroll:true});});
 document.addEventListener("visibilitychange",()=>{last=performance.now()});
 window.KrokoAds={sync:refreshButton};
 refreshButton(current());
})();
