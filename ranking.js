"use strict";
const Rank = (() => {
 const dayMs=86400000,keys=["feed","water","play","clean"];
 const dateOf=d=>new Date(d+"T00:00:00Z");
 const iso=d=>d.toISOString().slice(0,10);
 const shift=(d,n)=>iso(new Date(dateOf(d).getTime()+n*dayMs));
 const monday=d=>shift(d,-((dateOf(d).getUTCDay()+6)%7));

 const period=d=>({week:monday(d),month:d.slice(0,7)+"-01",previous:shift(monday(d),-7)});
 const empty=()=>({pts:0,steps:0});
 const scoreUnits=n=>Math.round(n*10);
 const add=(a,b)=>(scoreUnits(a)+scoreUnits(b))/10;
 function daily(r,d,today,steps){
  const amounts=keys.map(k=>Math.max(0,Math.min(100,Math.floor(Number(r["rank_"+k+":"+d])||0))));
  const sick=!!r["rank_sick:"+d],complete=amounts.every(n=>n>=10);
  const bonus=d<today&&complete&&!sick?10:0;
  const parts=[Math.min(50,Math.floor(steps/160)),...amounts.map(n=>n/10),bonus];
  return {parts,pts:parts.reduce(add,0),steps,complete,sick,amounts};
 }
 function calculate(r,today,nick,breed,stage){
  const dates=new Set([today]),periods=period(today);
  let walked=0,streak=0,best=0,last="",seniors=0;
  const sums={week:empty(),month:empty(),all:empty(),previous:empty()};
  for(const key of Object.keys(r)){
   if(key.startsWith("rank_senior:")&&r[key])seniors++;
   if(/^(?:game_day|hc_day|rank_(?:active|feed|water|play|clean|sick)):\d{4}-\d{2}-\d{2}$/.test(key))dates.add(key.slice(-10));
  }
  let now;
  for(const date of [...dates].sort()){
   if(date>today)continue;
   const steps=Math.max(0,r["game_day:"+date]||0,r["hc_day:"+date]||0);
   walked+=steps;
   if(date<r.rank_start)continue;
   const result=daily(r,date,today,steps);
   if(date===today)now=result;
   for(const name of ["week","month","all","previous"]){
    if(name!=="all"&&date<periods[name]||name==="previous"&&date>=periods.week)continue;
    sums[name].steps+=steps;sums[name].pts=add(sums[name].pts,result.pts);
   }
   if(date<today&&r["rank_active:"+date]&&!result.sick){
    streak=last&&shift(last,1)===date?streak+1:1;
    last=date;best=Math.max(best,streak);
   }
  }
  const me={id:r.rank_id,nick,breed:breed||"",stage:stage||0,date:today,walked,day:{pts:now?.pts||0,steps:now?.steps||0},...sums,version:2};
  return {me,now:now||daily({},today,today,0),best,seniors,adopted:!!r.rank_adopted,periods};
 }
 const periodsList=["day","week","month","all","previous"];
 const checksum=bytes=>{
  let crc=0xffffffff;
  for(const byte of bytes){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
  return ((crc^0xffffffff)>>>0).toString(16).padStart(8,"0");
 };
 function encode(me,time,shareSteps=false){
  const data=[me.id,me.nick,me.breed,me.stage,me.date,time,shareSteps?me.walked:null];
  for(const k of periodsList)data.push(scoreUnits(me[k].pts),shareSteps?me[k].steps:null);
  const bytes=new TextEncoder().encode(JSON.stringify(data));
  return "KZ2-"+btoa(String.fromCharCode(...bytes)).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"")+"."+checksum(bytes);
 }
 function decode(input,today,now=Date.now()){
  const code=input.trim();
  if(code.length>2048||!/^KZ2-[A-Za-z0-9_-]+\.[a-f0-9]{8}$/.test(code))throw Error();
  const [payload,crc]=code.slice(4).split(".");
  const raw=atob(payload.replaceAll("-","+").replaceAll("_","/"));
  const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
  if(checksum(bytes)!==crc)throw Error();
  const v=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
  if(!Array.isArray(v)||v.length!==17)throw Error();
  const [id,nick,breed,stage,date,time,walked]=v;
  const integral=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
  if(typeof id!=="string"||!/^([a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/.test(id)
   ||typeof nick!=="string"||nick!==nick.trim()||nick.length<2||nick.length>24||/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/.test(nick)
   ||!["dachshund","schnauzer","cat",""].includes(breed)||!integral(stage,8)||(!breed&&stage)
   ||typeof date!=="string"||!/^\d{4}-\d\d-\d\d$/.test(date)||iso(dateOf(date))!==date||date>today
   ||!Number.isSafeInteger(time)||time>now+5*60000||Math.abs(time-dateOf(date).getTime())>2*dayMs
   ||!(walked===null||integral(walked,1e12)))throw Error();
  const result={id,nick,breed,stage,date,time,walked,version:2};
  let index=7;
  const weekDays=(dateOf(date)-dateOf(monday(date)))/dayMs+1;
  for(const name of periodsList){
   const units=v[index++],steps=v[index++];
   const max={day:900,week:1000*(weekDays-1)+900,month:1000*(Number(date.slice(-2))-1)+900,all:1e9,previous:7000}[name];
   if(!integral(units,max)||(walked===null?steps!==null:!integral(steps,walked)))throw Error();
   if(steps!==null && (name==="day"?units>500+400||units>Math.min(50,Math.floor(steps/160))*10+400:false))throw Error();
   result[name]={pts:units/10,steps};
  }
  const {day,week,month,all,previous}=result;
  if(day.pts>week.pts||day.pts>month.pts||scoreUnits(week.pts)+scoreUnits(previous.pts)>scoreUnits(all.pts)||month.pts>all.pts||
   (walked!==null&&(day.steps>week.steps||day.steps>month.steps||week.steps+previous.steps>all.steps||month.steps>all.steps||all.steps>walked)))throw Error();
  return result;
 }
 function rows(me,others,tab){
  const eligible=p=>p&&p.version===2&&(tab==="steps"?p.walked!==null:tab==="all"?true:tab==="day"?p.date===me.date:tab==="month"?me.date.slice(0,7)===p.date.slice(0,7):monday(me.date)===monday(p.date));
  const score=p=>tab==="steps"?p.walked:p[tab].pts;
  const list=[me,...others.filter(eligible)].sort((a,b)=>score(b)-score(a)||a.nick.localeCompare(b.nick,"pl"));
  let place=0;
  return list.map((p,i)=>{
   if(!i||score(list[i-1])!==score(p))place=i+1;
   return {p,place,score:score(p),steps:tab==="steps"?p.walked:p[tab].steps};
  });
 }
 return {period,shift,daily,calculate,encode,decode,rows};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=Rank;
if(typeof document!=="undefined")(()=>{
 const dialog=$("ranking"),tabs=[...dialog.querySelectorAll("[data-tab]")];
 const dateLabel=d=>d.split("-").reverse().join(".");
 const pointFmt=new Intl.NumberFormat("pl-PL",{minimumFractionDigits:1,maximumFractionDigits:1});
 const put=(parent,tag,cls,value)=>{
  const el=document.createElement(tag);if(cls)el.className=cls;if(value!==undefined)el.textContent=value;parent.append(el);return el;
 };
 let tab="day",snapshot,board,cache="",timer;
 function read(){
  render();
  const day=native?nativeState.date:localDay(new Date(Date.now()));
  const r=native?JSON.parse(native.getRanking()):{...profile.rank};
  if(!native)for(const [d,n] of Object.entries(profile.days))r["game_day:"+d]=n;
  const pet=native?nativeState:localPet();
  if(!r.rank_start||!r.rank_id)throw Error("no ranking");
  const next=JSON.stringify([day,r,pet.breed,pet.petStage,native?nativeState.nick:profile.nick]);
  if(cache===next)return false;
  snapshot=Rank.calculate(r,day,native?nativeState.nick:profile.nick,pet.breed,pet.petStage);
  board=JSON.parse(r.rank_board||'{"friends":[],"wins":[]}');
  if(!Array.isArray(board.friends)||!Array.isArray(board.wins))board={...board,friends:[],wins:[]};
  text("rankStart","Punkty hodowcy liczymy od "+dateLabel(r.rank_start)+". Historia kroków obejmuje też wcześniejsze dni.");
  cache=next;return true;
 }
 function save(data){
  // Wallet and ranking share the native durable board; keep the latest wallet.
  const latest=JSON.parse((native?JSON.parse(native.getRanking()).rank_board:profile.rank.rank_board)||"{}");
  if(latest.shop!==undefined)data={...data,shop:latest.shop};
  const encoded=JSON.stringify(data);
  if(native){if(!native.saveBoard(encoded))throw Error();}
  else{
   const prev=profile.rank.rank_board;
   profile.rank.rank_board=encoded;
   if(!persist()){profile.rank.rank_board=prev;throw Error();}
  }
  board=data;cache="";
 }
 function showBoard(){
  const {me,periods}=snapshot;
  const isBadges=tab==="badges",isLong=["week","previous","month","all"].includes(tab);
  hide("rankTable",isBadges);hide("rankToday",tab!=="day");hide("badgePanel",!isBadges);hide("rankPeriodSelect",!isLong);
  tabs.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.tab===(isLong?"week":tab))));
  if(isBadges){text("rankPeriod","Twoje osiągnięcia");return;}
  if(isLong)$("rankPeriodSelect").value=tab;
  text("rankValueLabel",tab==="steps"?"Kroki":"Punkty");
  const entries=Rank.rows(me,board.friends,tab);
  const range=(a,b)=>a===b?dateLabel(a):dateLabel(a)+" – "+dateLabel(b);
  text("rankPeriod",tab==="day"?dateLabel(me.date):tab==="steps"?"Wszystkie zarejestrowane kroki":tab==="all"?"Punkty od rozpoczęcia rankingu":tab==="month"?range(periods.month,me.date):tab==="previous"?dateLabel(periods.previous)+" – "+dateLabel(Rank.shift(periods.week,-1)):range(periods.week,me.date));

  text("rankCount","Liczba graczy · "+entries.length);
  const box=$("rankRows");box.replaceChildren();
  for(const {p,place,score,steps} of entries){
   const mine=p.id===me.id;
   const row=put(box,"div","rank-row"+(mine?" mine":""));
   put(row,"span","rank-place",entries.length===1?"–":place+".");
   if(p.stage){
    const img=put(row,"img");img.alt="";img.src=petPhotoPath(p.breed,p.stage);
   }else put(row,"span","rank-paw","🐾");
   const info=put(row,"div");
   put(info,"span","rank-name",p.nick+(mine?" · Ty":""));
   put(info,"small","",p.breed?BREEDS[p.breed].name+(p.stage?" · "+p.stage+"/8":" · oczekuje"):"Bez pupila");
   if(tab!=="steps"&&steps!==null)put(info,"small","",fmt.format(steps)+" kroków");
   if(!mine)put(info,"small","","Deklarowany · "+dateLabel(p.date));
   const scoreEl=put(row,"div","rank-points",tab==="steps"?fmt.format(score):pointFmt.format(score));
   put(scoreEl,"small","",tab==="steps"?"kroków":"pkt");
  }
  const stale=board.friends.length+1-entries.length;
  text("rankHint",stale?stale+" graczy poza tabelą: nieaktualny kod lub brak zgody na kroki.":entries.length===1?"Dodaj aktualny kod znajomego, żeby porównać wyniki.":"Wyniki znajomych nie są weryfikowane przez serwer.");
 }
 function showToday(){
  const {now}=snapshot;
  text("rankScore",pointFmt.format(now.pts)+" / 100 pkt");$("rankBar").value=now.pts;
  const box=$("rankBreakdown");box.replaceChildren();
  ["Kroki","Karmienie","Pojenie","Zabawa","Sprzątanie","Premia"].forEach((label,i)=>{
   const row=put(box,"div");put(row,"span","",label);put(row,"strong","",pointFmt.format(now.parts[i])+" / "+(i?10:50));
  });
  text("rankBonus",now.sick?"Dziś bez premii z powodu choroby.":now.complete?"Komplet opieki. Po północy +10 pkt, jeśli pupil nie zachoruje.":"Premia po północy za dzień bez choroby i min. 10% każdej potrzeby ("+now.amounts.filter(n=>n>=10).length+"/4).");
 }
 function badges(){
  const {me,adopted,seniors,best,periods}=snapshot;
  const last=Rank.rows(me,board.friends,"previous");
  const won=last.filter(row=>row.score>0).length>=2&&me.previous.pts>0&&last[0].score===me.previous.pts;
  if(won&&!board.wins.includes(periods.previous))save({...board,wins:board.wins.concat(periods.previous)});
  const items=[
   ["🐾","Pierwszy pupil","Zdobądź pierwszego pupila",adopted],
   ["❤️","Wzorowy opiekun","7 kolejnych dni z pupilem bez choroby · "+Math.min(7,best)+"/7",best>=7],
   ["🏅","Doświadczony hodowca","Wychowaj pupila do seniora",seniors>=1],
   ["🏆","Mistrz hodowli","Zajmij pierwsze miejsce w zestawieniu poprzedniego tygodnia. Wymieńcie kody po zakończeniu tygodnia. Minimum dwóch graczy z punktami.",board.wins.length>0],
   ["🌟","Wszechstronny hodowca","Wychowaj 3 różne rasy do seniora · "+seniors+"/3. Obecnie dostępne są trzy rasy.",seniors>=3],
   ["👟","Wytrwały spacerowicz","Zdobądź 100 000 kroków",me.walked>=100000]
  ];
  text("badgeSummary","Odznaki · "+items.filter(i=>i[3]).length+" / "+items.length);
  const panel=$("rankBadges");panel.replaceChildren();
  for(const [icon,title,desc,done] of items){
   const row=put(panel,"div","badge-line"+(done?"":" locked"));put(row,"span","",icon);
   const name=put(row,"div");put(name,"strong","",title+(done?" ✓":""));put(name,"small","",desc);
  }
 }
 function feedback(message,error=false){text("rankFeedback",message);$("rankFeedback").classList.toggle("failed",error);}
 function friends(){
  const panel=$("rankFriends");panel.replaceChildren();
  board.friends.forEach(p=>{
   const row=put(panel,"div","rank-friend");put(row,"span","",p.nick+" · "+dateLabel(p.date)+(p.version!==2?" · zaktualizuj kod":""));
   const btn=put(row,"button","small","Usuń");btn.type="button";
   btn.onclick=()=>{
    if(btn.textContent==="Usuń"){btn.textContent="Potwierdź";return;}
    try{save({...board,friends:board.friends.filter(a=>a.id!==p.id)});refresh(true);feedback("Usunięto wynik znajomego.");}
    catch{feedback("Nie udało się usunąć wyniku.",true);}
   };
  });
 }
 function refresh(force=false){
  try{
   if(read()||force){showBoard();showToday();badges();if(force)friends();}
   text("rankError","");
  }catch{ text("rankError","Nie udało się odczytać rankingu. Otwórz go ponownie."); }
 }
 $("openRanking").onclick=()=>{
  tab="day";cache="";feedback("");$("rankShareSteps").checked=false;$("friendCode").value="";hide("rankCode",true);
  dialog.querySelectorAll("details").forEach(d=>d.open=false);
  dialog.showModal();dialog.scrollTop=0;refresh(true);
  timer=setInterval(()=>{if(!document.hidden)refresh();},2000);
 };
 dialog.addEventListener("close",()=>clearInterval(timer));
 $("rankClose").onclick=()=>dialog.close();
 tabs.forEach(b=>b.onclick=()=>{tab=b.dataset.tab;showBoard();});
 $("rankPeriodSelect").onchange=()=>{tab=$("rankPeriodSelect").value;showBoard();};
 $("rankShareSteps").onchange=()=>{hide("rankCode",true);$("rankCode").value="";};
 function showCode(){
  read();const area=$("rankCode");area.value=Rank.encode(snapshot.me,Date.now(),$("rankShareSteps").checked);
  hide("rankCode",false);area.focus();area.select();feedback("Zaznaczony kod możesz skopiować i wysłać znajomemu.");
 }
 $("showCode").onclick=showCode;
 $("sendRank").onclick=async()=>{
  try{
   read();const code=Rank.encode(snapshot.me,Date.now(),$("rankShareSteps").checked);
   if(native?.shareRank&&native.shareRank(code))return;
   if(navigator.share){await navigator.share({text:code});return;}
   if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(code);feedback("Kod skopiowany.");return;}
  }catch(e){if(e.name==="AbortError")return;}
  showCode();
 };
 $("addRank").onclick=()=>{
  let guest;
  try{read();guest=Rank.decode($("friendCode").value,snapshot.me.date);}
  catch{feedback("Nieprawidłowy lub stary kod. Wklej cały aktualny kod KZ2- z KrokoZoo.",true);return;}
  if(guest.id===snapshot.me.id){feedback("To Twój własny kod.",true);return;}
  const old=board.friends.find(p=>p.id===guest.id);
  if(old&&old.version===2&&(old.time>=guest.time||old.date>guest.date)){feedback("Masz już ten wynik lub nowszy.",true);return;}
  if(!old&&board.friends.length>=100){feedback("Lista jest pełna. Usuń jeden z wyników.",true);return;}
  try{
   save({...board,friends:board.friends.filter(p=>p.id!==guest.id).concat(guest)});
   $("friendCode").value="";refresh(true);
   feedback((old?"Zaktualizowano wynik gracza ":"Dodano gracza ")+guest.nick+".");
  }catch{feedback("Nie udało się zapisać wyniku.",true);}
 };
})();
