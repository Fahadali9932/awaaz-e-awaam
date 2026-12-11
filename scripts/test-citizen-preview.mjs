// This smoke test is hard-pinned to the isolated preview, never production.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const origin='https://fix-v57-cookie-sessions.awaaz-e-awam.pages.dev';
const browser=await chromium.launch({headless:true});
try {
  const status=await fetch(origin+'/api/citizen/session',{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
  assert.equal(status.status,401,'Preview runtime must be active and require authentication');
  assert.match(status.headers.get('cache-control')??'',/no-store/);
  assert.equal((await status.json()).error,'Sign in required');
  for(const [width,height] of [[1440,900],[768,1024],[390,844],[320,700]]) {
    const context=await browser.newContext({viewport:{width,height},isMobile:width<600,hasTouch:width<600});
    try {
      const page=await context.newPage();
      await page.goto(origin+'/login',{waitUntil:'domcontentloaded'});
      const notice=page.getByRole('region',{name:'Cookie notice'});
      await notice.waitFor({state:'visible',timeout:15000});
      const rect=await notice.boundingBox();
      assert.ok(rect&&rect.x>=-1&&rect.x+rect.width<=width+1&&rect.y>=-1&&rect.y+rect.height<=height+1,'Cookie notice fits viewport');
      await page.getByRole('button',{name:'Manage cookies',exact:true}).click();
      const dialog=page.getByRole('dialog',{name:'Cookie preferences'});
      await dialog.waitFor({state:'visible'});
      const dialogRect=await dialog.boundingBox();
      assert.ok(dialogRect&&dialogRect.x>=-1&&dialogRect.x+dialogRect.width<=width+1&&dialogRect.y>=-1&&dialogRect.y+dialogRect.height<=height+1,'Preference dialog fits viewport');
      await dialog.getByRole('button',{name:'Essential only',exact:true}).click();
      await dialog.waitFor({state:'hidden'});
      await page.reload({waitUntil:'domcontentloaded'});
      await page.getByRole('textbox',{name:/email/i}).waitFor({state:'visible'});
      assert.equal(await notice.count(),0,'Preference persists across reload');
      const result=await page.evaluate(async()=>{
        const auth=await fetch('/api/citizen/session',{cache:'no-store'});
        const csrf=await fetch('/api/citizen/session/logout',{method:'POST'});
        return {status:auth.status,csrf:csrf.status,private:auth.headers.get('cache-control')?.includes('no-store'),legacyKeys:Object.keys(localStorage).filter(k=>/^sb-.*-auth-token$/.test(k)).length};
      });
      assert.deepEqual(result,{status:401,csrf:403,private:true,legacyKeys:0});
      await page.goto(origin+'/dashboard',{waitUntil:'domcontentloaded'});
      await page.waitForURL(url=>url.origin===origin&&url.pathname==='/login',{timeout:15000});
      console.log('PASS preview '+width+'px: consent, preferences, anonymous session, CSRF, protected dashboard');
    }finally{await context.close();}
  }
  const invalid=await fetch(origin+'/api/citizen/session/login',{method:'POST',redirect:'error',headers:{Origin:origin,'X-Awaaz-CSRF':'1','Content-Type':'application/json'},body:JSON.stringify({email:'invalid',password:'not-a-real-password',remember:false})});
  assert.equal(invalid.status,400,'Malformed login must be rejected before contacting provider');
  assert.equal(invalid.headers.get('set-cookie'),null,'Malformed login must not issue a session');
  console.log('PASS malformed login cannot issue session cookie');
}finally{await browser.close();}
