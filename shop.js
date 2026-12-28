"use strict";
// Wallet is derived from the durable step ledger, not sensor callbacks.
// Purchases are persisted with the breeder board, independently of pet resets.
const PawShop=(()=>{
 const cats=["background","bowl","bed","toy"];
 const names={background:"Tła",bowl:"Miski",bed:"Legowiska",toy:"Zabawki"};
 const art="./assets/shop/";
 const entries=[
  {id:"bg-default",cat:"background",name:"Dom rodzinny",price:0,img:"./assets/scene-living-wide.webp"},
  {id:"bg-salon",cat:"background",name:"Przytulny salon",price:100,img:art+"bg-salon.webp"},
  {id:"bg-kominek",cat:"background",name:"Salon przy kominku",price:120,img:art+"bg-kominek.webp"},
  {id:"bg-sypialnia",cat:"background",name:"Jasna sypialnia",price:130,img:art+"bg-sypialnia.webp"},
  {id:"bg-taras",cat:"background",name:"Słoneczny taras",price:150,img:art+"bg-taras.webp"},
  {id:"bg-oranzeria",cat:"background",name:"Ogród zimowy",price:180,img:art+"bg-oranzeria.webp"},
  // Retain legacy item IDs and prices so earlier purchases remain owned.
  {id:"bg-las",cat:"background",name:"Ogród różany",price:200,img:art+"bg-roze.webp"},
  {id:"bg-altana",cat:"background",name:"Altana ogrodowa",price:220,img:art+"bg-altana.webp"},
  {id:"bg-dziedziniec",cat:"background",name:"Kwiatowy dziedziniec",price:240,img:art+"bg-dziedziniec.webp"},
  {id:"bg-plaza",cat:"background",name:"Stylowa weranda",price:250,img:art+"bg-weranda.webp"},
  {id:"bg-sad",cat:"background",name:"Przydomowy sad",price:280,img:art+"bg-sad.webp"},
  {id:"bowl-default",cat:"bowl",name:"Miska podstawowa",price:0,mark:"🥣"},
  {id:"bowl-green",cat:"bowl",name:"Zielona ceramika",price:30,img:art+"bowl-green.webp"},
  {id:"bowl-cream",cat:"bowl",name:"Kremowa z łapką",price:45,img:art+"bowl-cream.webp"},
  {id:"bowl-terra",cat:"bowl",name:"Ceramika terakotowa",price:55,img:art+"bowl-terra.webp"},
  {id:"bowl-blue",cat:"bowl",name:"Stalowa granatowa",price:70,img:art+"bowl-blue.webp"},
  {id:"bowl-pink",cat:"bowl",name:"Różowa porcelana",price:90,img:art+"bowl-pink.webp"},
  {id:"bowl-marble",cat:"bowl",name:"Marmurowa biel",price:120,img:art+"bowl-marble.webp"},
  {id:"bowl-oak",cat:"bowl",name:"Podwójna na stojaku",price:160,img:art+"bowl-oak.webp"},
  {id:"bowl-gold",cat:"bowl",name:"Czarno-złota",price:220,img:art+"bowl-gold.webp"},
  {id:"bed-default",cat:"bed",name:"Bez dodatkowego legowiska",price:0,mark:"—"},
  {id:"bed-mat",cat:"bed",name:"Granatowa mata",tier:"Podstawowe",price:55,img:art+"bed-mat.webp"},
  {id:"bed-beige",cat:"bed",name:"Miękkie beżowe",tier:"Komfort",price:80,img:art+"bed-beige.webp"},
  {id:"bed-cocoa",cat:"bed",name:"Czekoladowe posłanie",tier:"Komfort",price:100,img:art+"bed-cocoa.webp"},
  {id:"bed-green",cat:"bed",name:"Pikowane zielone",tier:"Komfort",price:140,img:art+"bed-green.webp"},
  {id:"bed-donut",cat:"bed",name:"Puchaty kokon",tier:"Premium",price:160,img:art+"bed-donut.webp"},
  {id:"bed-wicker",cat:"bed",name:"Wiklinowy kosz",tier:"Premium",price:200,img:art+"bed-wicker.webp"},
  {id:"bed-platform",cat:"bed",name:"Drewniane na nóżkach",tier:"Premium",price:270,img:art+"bed-platform.webp"},
  {id:"bed-sofa",cat:"bed",name:"Aksamitna sofa",tier:"Luksus",price:350,img:art+"bed-sofa.webp"},
  {id:"toy-default",cat:"toy",name:"Bez dodatkowej zabawki",price:0,mark:"—"},
  {id:"toy-ball",cat:"toy",name:"Kolorowa piłka",price:20,img:art+"toy-ball.webp"},
  {id:"toy-bone",cat:"toy",name:"Gumowa kostka",price:25,img:art+"toy-bone.webp"},
  {id:"toy-fox",cat:"toy",name:"Pluszowy lisek",price:35,img:art+"toy-fox.webp"},
  {id:"toy-rope",cat:"toy",name:"Sznur do zabawy",price:45,img:art+"toy-rope.webp"},
  {id:"toy-treat",cat:"toy",name:"Piłka na przysmaki",price:50,img:art+"toy-treat.webp"},
  {id:"toy-ropeball",cat:"toy",name:"Pleciona piłka",price:55,img:art+"toy-ropeball.webp"},
  {id:"toy-ring",cat:"toy",name:"Gumowy ring",price:65,img:art+"toy-ring.webp"},
  {id:"toy-puzzle",cat:"toy",name:"Drewniana łamigłówka",price:100,img:art+"toy-puzzle.webp"}
 ].map(Object.freeze);
 Object.freeze(entries);
 const byId=new Map(entries.map(v=>[v.id,v]));
 const defaults=Object.fromEntries(cats.map(c=>[c,entries.find(i=>i.cat===c&&i.price===0).id]));
 const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
 const obj=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
 function normalize(raw){
  if(raw===undefined)return {v:1,owned:{},selected:{...defaults}};
  if(!obj(raw)||raw.v!==1||!obj(raw.owned)||!obj(raw.selected))throw Error("Nie można odczytać zakupów.");
  const owned={};
  for(const [id,paid] of Object.entries(raw.owned)){
   if(!/^[a-z0-9][a-z0-9-]{0,50}$/.test(id)||id==="constructor"||id==="prototype"||!Number.isSafeInteger(paid)||paid<=0||paid>1e8)throw Error("Nieprawidłowy zapis zakupów.");
   owned[id]=paid;
  }
  const selected={...defaults};
  for(const cat of cats){
   const item=byId.get(raw.selected[cat]);
   if(item&&item.cat===cat&&(item.price===0||own(owned,item.id)))selected[cat]=item.id;
  }
  return {v:1,owned,selected};
 }
 function parseBoard(raw){
  if(raw===undefined||raw==="")return {friends:[],wins:[]};
  const b=JSON.parse(raw);
  if(!obj(b))throw Error("Nie można odczytać zapisu gry.");
  // Retain every existing property (ranking, wins and wallet).
  return {...b,friends:Array.isArray(b.friends)?b.friends:[],wins:Array.isArray(b.wins)?b.wins:[]};
 }
 function earned(steps){return Number.isSafeInteger(steps)&&steps>=0?Math.floor(steps/100):0;}
 function balance(s,steps){return Math.max(0,earned(steps)-Object.values(s.owned).reduce((a,b)=>a+b,0));}
 function owns(s,id){const i=byId.get(id);return !!i&&(i.price===0||own(s.owned,id));}
 function purchase(s,id,steps){
  const i=byId.get(id);
  if(!i||!i.price)throw Error("Nieprawidłowy przedmiot.");
  if(owns(s,id))throw Error("Ten przedmiot już masz.");
  if(balance(s,steps)<i.price)throw Error("Za mało Łapek.");
  return {v:1,owned:{...s.owned,[id]:i.price},selected:{...s.selected,[i.cat]:id}};
 }
 function equip(s,id){
  const i=byId.get(id);
  if(!i||!owns(s,id))throw Error("Najpierw kup ten przedmiot.");
  return {v:1,owned:{...s.owned},selected:{...s.selected,[i.cat]:id}};
 }
 return {cats,names,entries,byId,defaults,normalize,parseBoard,earned,balance,owns,purchase,equip};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=PawShop;
if(typeof document!=="undefined")(()=>{
 const S=PawShop,dialog=$("shopDialog"),buttons=[...dialog.querySelectorAll("[data-shop-tab]")],filters=[...dialog.querySelectorAll("[data-shop-cat]")];
 let category="background",mode="store",wallet=S.normalize(undefined),steps=0,loaded=false,error="",pending=null,busy=false,lastDraw="",lastEquipment="";
 const put=(parent,tag,cls,value)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(value!==undefined)e.textContent=value;parent.append(e);return e;};
 function rawBoard(){return native?JSON.parse(native.getRanking()).rank_board:profile.rank?.rank_board;}
 function read(){
  try{const b=S.parseBoard(rawBoard());wallet=S.normalize(b.shop);error="";loaded=true;}
  catch{error="Nie udało się odczytać zapisanych zakupów. Spróbuj ponownie.";loaded=false;}
 }
 function updateHeader(has){
  hide("openShop",!has);if(!has)return;
  text("pawBalance",error?"—":fmt.format(S.balance(wallet,steps)));
  const label=error?"Sklep zoologiczny":"Sklep zoologiczny — "+fmt.format(S.balance(wallet,steps))+" Łapek";
  if($("openShop").getAttribute("aria-label")!==label)$("openShop").setAttribute("aria-label",label);
 }
 function showEquipped(){
  const signature=JSON.stringify(wallet.selected);if(signature===lastEquipment)return;lastEquipment=signature;
  const habitat=$("petHabitat");
  const bg=S.byId.get(wallet.selected.background),bed=S.byId.get(wallet.selected.bed),bowl=S.byId.get(wallet.selected.bowl),toy=S.byId.get(wallet.selected.toy);
  habitat.dataset.shopBg=bg.price?bg.id:"default";
  habitat.dataset.shopBed=bed.price?bed.id:"default";
  habitat.dataset.shopBowl=bowl.price?bowl.id:"default";
  // The chosen bowl stays equipped through sleep, naps and every activity.
  hide("waterBowl",!!bowl.price);
  habitat.dataset.shopToy=toy.price?toy.id:"default";
  for(const [id,item] of [["shopBed",bed],["shopBowl",bowl],["shopToy",toy]]){
   const img=$(id);if(item.price&&img.getAttribute("src")!==item.img)img.setAttribute("src",item.img);
   hide(id,!item.price);
  }
 }
 function updateConfirm(){
  const i=S.byId.get(pending);hide("shopConfirm",!i);
  if(i){text("shopConfirmText","Kupić „"+i.name+"” za "+i.price+" 🐾? Przedmiot zostanie od razu ustawiony.");$("shopConfirmBuy").disabled=busy||!!error||S.balance(wallet,steps)<i.price;}
 }
 function draw(force=false){
  if(!dialog.open)return;
  const bal=S.balance(wallet,steps),key=JSON.stringify([category,mode,wallet,bal,error,busy]);
  text("shopBalance",error?"—":fmt.format(bal));text("shopNext",fmt.format(S.earned(steps))+" zdobytych · "+fmt.format(Object.values(wallet.owned).reduce((a,b)=>a+b,0))+" wydanych");
  updateConfirm();
  if(!force&&key===lastDraw)return;lastDraw=key;
  buttons.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.shopTab===mode)));
  filters.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.shopCat===category)));
  const grid=$("shopItems");grid.replaceChildren();
  if(error){text("shopFeedback",error);return;}
  const list=S.entries.filter(i=>i.cat===category&&(mode==="store"||S.owns(wallet,i.id)));
  for(const item of list){
   const owned=S.owns(wallet,item.id),active=wallet.selected[item.cat]===item.id;
   const card=put(grid,"article","shop-item"+(active?" equipped":""));
   const preview=put(card,"div","shop-preview "+(item.cat==="background"?"scenery":"object"));
   if(item.img){const img=put(preview,"img");img.src=item.img;img.alt="";img.loading="lazy";}else put(preview,"span","shop-mark",item.mark);
   if(active)put(preview,"span","shop-active","Ustawione");
   put(card,"strong","shop-name",item.name);
   if(item.tier){const tier=put(card,"small","shop-tier",item.tier);tier.dataset.tier=item.tier.toLowerCase();}
   const button=put(card,"button","shop-item-action",active?"Ustawione":owned?"Ustaw":fmt.format(item.price)+" 🐾 · Kup");
   button.type="button";button.disabled=busy||active||(!owned&&bal<item.price);
   if(!owned&&bal<item.price)button.setAttribute("aria-label",item.name+" — brakuje "+(item.price-bal)+" Łapek");
   if(!owned&&bal<item.price)put(card,"small","shop-short","Brakuje "+fmt.format(item.price-bal)+" 🐾");
   button.onclick=()=>{text("shopFeedback","");if(owned){pending=null;commit(item.id,false);}else{pending=item.id;updateConfirm();$("shopConfirmBuy").focus();}};
  }
 }
 function sync(total,has=true){
  if(Number.isSafeInteger(total)&&total>=0)steps=total;
  if(has&&!loaded&&!error)read();
  updateHeader(has);
  if(has){showEquipped();draw();}
 }
 function refreshBoard(){
  read();
  if(native){
   const current=JSON.parse(native.getState());if(!validNick(current.nick))throw Error("Brak profilu.");
   if(!Number.isSafeInteger(current.total)||current.total<0)throw Error("Brak aktualnego wyniku kroków.");
   steps=current.total;
  }else{
   if(storageBroken)throw Error("Zapis gry jest niedostępny.");
   const latest=loadProfile();if(!validNick(latest.nick))throw Error("Brak profilu.");
   // Merge the most recent on-disk profile before the single atomic write.
   profile=latest;steps=Object.values(profile.days).reduce((a,b)=>a+b,0);read();
  }
  if(error)throw Error(error);
 }
 function save(next){
  const board=S.parseBoard(rawBoard()),encoded=JSON.stringify({...board,shop:next});
  if(native){if(!native.saveBoard(encoded))throw Error("Nie udało się zapisać zakupu.");}
  else{
   const prev=profile.rank.rank_board;
   profile.rank.rank_board=encoded;
   if(!persist()){profile.rank.rank_board=prev;throw Error("Nie udało się zapisać zakupu.");}
  }
 }
 async function commit(id,buy){
  if(busy)return;busy=true;draw(true);
  try{
   const action=()=>{
    refreshBoard();
    const next=buy?S.purchase(wallet,id,steps):S.equip(wallet,id);
    save(next);wallet=next;pending=null;
   };
   if(!native&&navigator.locks?.request)await navigator.locks.request("krokozoo-wallet:"+location.pathname,action);else action();
   text("shopFeedback",buy?"Kupiono i ustawiono!":"Wyposażenie ustawione.");
  }catch(e){text("shopFeedback",e.message||"Nie udało się zapisać.");}
  finally{busy=false;updateHeader(true);showEquipped();draw(true);}
 }
 $("openShop").onclick=()=>{
  try{refreshBoard();}catch(e){error=e.message||"Nie udało się odczytać zakupów.";}
  mode="store";category="background";pending=null;lastDraw="";text("shopFeedback","");
  updateHeader(true);showEquipped();dialog.showModal();draw(true);dialog.scrollTop=0;
 };
 $("shopClose").onclick=()=>{if(!busy){pending=null;dialog.close();}};
 dialog.addEventListener("cancel",e=>{if(busy)e.preventDefault();});
 dialog.addEventListener("close",()=>{pending=null;updateConfirm();});
 $("shopConfirmCancel").onclick=()=>{pending=null;updateConfirm();};
 $("shopConfirmBuy").onclick=()=>{if(pending)commit(pending,true);};
 buttons.forEach(b=>b.onclick=()=>{if(busy)return;mode=b.dataset.shopTab;pending=null;text("shopFeedback","");draw(true);});
 filters.forEach(b=>b.onclick=()=>{if(busy)return;category=b.dataset.shopCat;pending=null;text("shopFeedback","");draw(true);});
 window.KrokoShop={sync,reload:()=>{loaded=false;error="";read();updateHeader(validNick(native?nativeState?.nick:profile.nick));showEquipped();draw(true);}};
 sync(native?nativeState?.total:Object.values(profile.days).reduce((a,b)=>a+b,0),validNick(native?nativeState?.nick:profile.nick));
})();
