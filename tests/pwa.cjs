const {chromium}=require("playwright");const assert=require("node:assert/strict");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH||undefined,headless:true,args:["--no-sandbox"]});
 const ctx=await browser.newContext({viewport:{width:393,height:873},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:"allow"});
 const page=await ctx.newPage();const errors=[];page.on("pageerror",e=>errors.push(String(e)));
 await page.addInitScript(()=>{if(!window.DeviceMotionEvent)window.DeviceMotionEvent=function(){}});
 const url=process.env.TEST_URL||"http://127.0.0.1:8765/";
 await page.goto(url);await page.locator("#auth").waitFor();
 await page.screenshot({path:"pwa1003_start.png",fullPage:true});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.locator("#nick").fill("Mariusz");await page.locator("#startGame").click();
 await page.locator("#dashboard").waitFor();assert.equal(await page.locator("#today").textContent(),"0");
 await page.locator("#wakeScreen").uncheck();await page.locator("#tracking").click();
 await page.waitForFunction(()=>document.querySelector("#statusText").textContent==="Oczekiwanie na czujnik");
 // Synthetic physical signal ONLY for automated test; not shipped as a UI feature.
 await page.evaluate(()=>new Promise(resolve=>{
  let start=performance.now();const tm=setInterval(()=>{
    let t=performance.now()-start;
    const event=new Event("devicemotion");Object.defineProperty(event,"accelerationIncludingGravity",{value:{x:0,y:0,z:9.81+(t>800?2*Math.sin((t-800)/1000*1.8*2*Math.PI):0)}});
    window.dispatchEvent(event);
    if(t>5400){clearInterval(tm);resolve()}
  },20)
 }));
 const n=Number((await page.locator("#today").textContent()).replace(/\s/g,""));assert.ok(n>=5&&n<=12,n);
 assert.equal(await page.locator("#statusText").textContent(),"Licznik aktywny");
 await page.screenshot({path:"pwa1003_dashboard.png",fullPage:true});
 await page.locator("#tracking").click();assert.equal(await page.locator("#statusText").textContent(),"Licznik wyłączony");
 await page.reload();await page.locator("#dashboard").waitFor();assert.equal(Number((await page.locator("#today").textContent()).replace(/\s/g,"")),n);
 await page.locator("#editNick").click();await page.locator("#newNick").fill("Mariusz2");await page.locator("#editForm .primary").click();
 assert.match(await page.locator("#greeting").textContent(),/Mariusz2/);
 await page.evaluate(()=>navigator.serviceWorker.ready);await ctx.setOffline(true);
 await page.reload();await page.locator("#dashboard").waitFor();assert.match(await page.locator("#greeting").textContent(),/Mariusz2/);
 assert.equal(Number((await page.locator("#today").textContent()).replace(/\s/g,"")),n);
 assert.equal(errors.length,0);await browser.close();
 console.log("PASS: local profile, experimental motion event tracking, stop, reload persistence, rename, offline shell, mobile layout, no JS errors");
})().catch(err=>{console.error(err);process.exit(1)});
