"use strict";
// Read-only collection. The breed registry and existing senior achievements
// are the source of truth; no separate persistence, counters or breed list.
(()=>{
 const dialog=$("animalsDialog"),settings=$("settingsDialog");
 let timer=null,cache="";
 function node(tag,cls,value){
  const el=document.createElement(tag);if(cls)el.className=cls;
  if(value!==undefined)el.textContent=value;return el;
 }
 function snapshot(){
  // PWA and native follow the same model used on the game screen and ranking.
  const current=native?(nativeState||{}):localPet();
  let history=null;
  try{
   history=native?JSON.parse(native.getRanking()):profile.rank||{};
   if(!history||typeof history!=="object"||Array.isArray(history))throw Error();
  }catch{history=null;}
  const cards=Object.entries(BREEDS).map(([id,breed])=>{
   const active=current.breed===id;
   const stage=active?Math.max(0,Math.min(STAGE_COUNT,Math.trunc(Number(current.petStage)||0))):0;
   const complete=stage===STAGE_COUNT||history?.["rank_senior:"+id]===true;
   const shownStage=active&&stage?stage:complete?STAGE_COUNT:Math.min(3,STAGE_COUNT);
   const walked=active&&!stage?Math.max(0,Math.min(UNLOCK,Math.trunc(Number(current.petWalked)||0))):0;
   return {id,name:breed.name,active,stage,complete,shownStage,walked};
  });
  return {cards,historyAvailable:history!==null};
 }
 function draw(force=false){
  if(!dialog.open)return;
  const {cards,historyAvailable}=snapshot(),next=JSON.stringify([cards,historyAvailable]);
  if(!force&&cache===next)return;
  cache=next;
  const done=cards.filter(x=>x.complete).length;
  text("animalsCount",historyAvailable?done+" / "+cards.length:"— / "+cards.length);
  const bar=$("animalsProgress");bar.max=Math.max(1,cards.length);bar.value=done;
  text("animalsError",historyAvailable?"":"Nie udało się odczytać historii hodowli. Ponawiam odczyt.");
  const list=$("animalsList");list.replaceChildren();
  for(const card of cards){
   const li=node("li","animal-card"+(card.active?" current":"")+(card.complete?" completed":""));
   li.dataset.breed=card.id;
   const img=node("img","animal-photo");img.src=petPhotoPath(card.id,card.shownStage);img.alt="";img.loading="lazy";
   const info=node("div","animal-info"),tags=node("div","animal-tags");
   info.append(node("strong","animal-name",card.name));
   if(card.active)tags.append(node("span","animal-tag active","Aktualnie hodowany"));
   if(card.complete)tags.append(node("span","animal-tag done","✓ Ukończony"));
   if(!card.active&&!card.complete)tags.append(node("span","animal-tag",historyAvailable?"Do wyboru":"Status nieznany"));
   info.append(tags);
   if(card.active){
    info.append(node("span","animal-detail",card.stage?"Etap "+card.stage+" / "+STAGE_COUNT+(card.stage===STAGE_COUNT?" · Senior":""):"Oczekuje na adopcję · "+card.walked+" / "+UNLOCK+" kroków"));
   }else if(card.complete)info.append(node("span","animal-detail","Senior · etap "+STAGE_COUNT+" / "+STAGE_COUNT));
   li.append(img,info);list.append(li);
  }
 }
 $("openAnimals").onclick=()=>{
  if(!settings.open||dialog.open)return;
  // Refresh current pet before reading the achievement ledger.
  render();cache="";
  dialog.showModal();dialog.scrollTop=0;draw(true);
  clearInterval(timer);timer=setInterval(()=>{if(!document.hidden)draw()},1500);
 };
 $("animalsClose").onclick=()=>dialog.close();
 dialog.addEventListener("close",()=>{clearInterval(timer);timer=null;cache="";if(settings.open)$("openAnimals").focus({preventScroll:true});});
 settings.addEventListener("close",()=>{if(dialog.open)dialog.close();});
})();
