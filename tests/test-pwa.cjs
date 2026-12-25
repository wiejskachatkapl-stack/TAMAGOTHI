const {chromium}=require('playwright');const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH||undefined,headless:true,args:['--no-sandbox']});
 const ctx=await browser.newContext({viewport:{width:393,height:873},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'allow'});
 const page=await ctx.newPage();let errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(process.env.TEST_URL||'http://127.0.0.1:8765/');await page.locator('#authTitle').waitFor();
 assert.equal(await page.locator('#authSubmit').isDisabled(),true);
 await page.screenshot({path:'pwa_login_check.png',fullPage:true});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.locator('#demo').click();await page.locator('#dashboard').waitFor();assert.equal(await page.locator('#today').textContent(),'—');
 await page.screenshot({path:'pwa_dashboard_check.png',fullPage:true});
 await page.locator('#logout').click();
 await page.locator('#settings').click();await page.locator('#apiKey').fill('AIzaFakePublicTestKey_123456789012345');await page.locator('#databaseURL').fill('https://krokozoo-test-default-rtdb.europe-west1.firebasedatabase.app');await page.locator('#configForm .primary').click();assert.equal(await page.locator('#authSubmit').isDisabled(),false);
 const d=await page.evaluate(()=>{let d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')});
 await page.route('https://identitytoolkit.googleapis.com/**',r=>r.fulfill({json:{localId:'mock-uid',email:'test@example.com',idToken:'mock-id',refreshToken:'mock-refresh',expiresIn:'3600'},headers:{'Access-Control-Allow-Origin':'*'}}));
 let profile=null;let dbCalls=0;
 await page.route('https://**.firebasedatabase.app/**',async r=>{
  const req=r.request();dbCalls++;
  if(req.method()==='PUT'){profile=JSON.parse(req.postData());await r.fulfill({json:profile,headers:{'Access-Control-Allow-Origin':'*'}});return}
  await r.fulfill({json:{profile:profile||{nick:'Test'},steps:{device_abc123:{'2026-01-01':700,[d]:1234},device_xyz123:{[d]:1000}}},headers:{'Access-Control-Allow-Origin':'*'}});
 });
 await page.locator('#switchAuth').click();await page.locator('#nick').fill('Testowy');await page.locator('#email').fill('test@example.com');await page.locator('#password').fill('haslo123');await page.locator('#authSubmit').click();
 await page.waitForFunction(()=>document.querySelector('#today').textContent.replace(/\s/g,'')==='1234');
 assert.equal((await page.locator('#total').textContent()).replace(/\s/g,''),'1934');
 assert.match(await page.locator('#greeting').textContent(),/Testowy/);assert.ok(dbCalls>=2);
 await page.screenshot({path:'pwa_online_check.png',fullPage:true});
 await page.reload();await page.waitForFunction(()=>document.querySelector('#today').textContent.replace(/\s/g,'')==='1234');
 assert.equal(errors.length,0);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.evaluate(()=>navigator.serviceWorker.ready);await ctx.setOffline(true);await page.reload();await page.locator('#dashboard').waitFor();assert.equal(await page.locator('#modeLabel').textContent(),'Konto online');
 await ctx.setOffline(false);await browser.close();console.log('PASS mobile layout, settings, demo, mocked signup+profile+step aggregation, persisted session, offline PWA shell, no JavaScript errors');
})().catch(err=>{console.error(err);process.exit(1)});
