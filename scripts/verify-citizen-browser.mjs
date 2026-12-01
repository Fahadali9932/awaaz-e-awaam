import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { join } from 'node:path';

const require = createRequire(join(process.env.BROWSER_TEST_TOOLS, 'package.json'));
const { chromium } = require('playwright');
const base = 'http://127.0.0.1:4173';
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4173', '--strictPort'], { stdio: 'inherit' });
const out = 'browser-verification';
await mkdir(out, { recursive: true });
let browser;
try {
  for (let n = 0; n < 60; n++) {
    try { if ((await fetch(base)).ok) break; } catch {}
    await new Promise(resolve => setTimeout(resolve, 500));
    if (n === 59) throw Error('Preview server unavailable');
  }
  browser = await chromium.launch({ headless: true });
  // Prove the initial HTML has visible, meaningful content with JavaScript disabled.
  for (const viewport of [{width:1440,height:900}, {width:320,height:640}]) {
    const context = await browser.newContext({viewport, javaScriptEnabled:false});
    const page = await context.newPage();
    const response = await page.goto(base, {waitUntil:'domcontentloaded'});
    assert.ok(response?.ok());
    await page.locator('[data-home-snapshot] h1').waitFor({state:'visible'});
    assert.match(await page.locator('[data-home-snapshot] h1').innerText(), /YOUR VOICE/);
    assert.equal(await page.locator('[data-home-snapshot] main a[href="/submit"]').first().isVisible(), true);
    assert.equal(await page.locator('[data-home-snapshot] footer a[href="/about"]').count() > 0, true);
    await page.screenshot({path:join(out, 'no-js-home-'+viewport.width+'.png')});
    console.log('PASS static homepage without JavaScript '+viewport.width);
    await context.close();
  }
  const widths = [{width:1440,height:900},{width:768,height:1024},{width:390,height:844},{width:320,height:640},{width:568,height:320}];
  const paths = ['/', '/submit', '/track', '/login', '/register', '/account', '/about', '/contact', '/faq', '/privacy-policy', '/terms-of-use'];
  for (const viewport of widths) {
    for (const language of viewport.width === 320 || viewport.width === 390 ? ['en', 'ur'] : ['en']) {
      const context = await browser.newContext({ viewport, reducedMotion:'reduce', hasTouch:viewport.width < 768 });
      await context.addInitScript(lang => { localStorage.setItem('preferred_language', lang); localStorage.setItem('awaaz_cookie_preferences_v1', JSON.stringify({version:1,choice:'essential',savedAt:Date.now()})); }, language);
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      for (const path of paths) {
        await page.goto(base + path, {waitUntil:'domcontentloaded'});
        await page.locator('[data-home-snapshot]').waitFor({state:'detached',timeout:15000});
        await page.locator('#citizen-main h1').first().waitFor({state:'visible',timeout:15000});
        await page.locator('html[lang="'+language+'"]').waitFor({state:'attached'});
        if(path==='/track'){
          assert.equal(await page.locator('#citizen-main a[href="/karachi-map"]').count(),0,'Private tracking must not link to the public issue map');
          assert.equal(await page.locator('#tracking-number-input').isVisible(),true,'Private tracking input retained');
        }
        const header = page.getByTestId('citizen-header');
        await header.waitFor();
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 2);
        assert.equal(overflow, false, path + ' document horizontal overflow at ' + viewport.width + ' ' + language);
        const boxes = await header.locator('a,button').evaluateAll(nodes => nodes.filter(el=>el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden').map(el=>({label:el.getAttribute('aria-label')||el.textContent, left:el.getBoundingClientRect().left,right:el.getBoundingClientRect().right})));
        for (const b of boxes) assert.ok(b.left >= -1 && b.right <= viewport.width + 1, path + ' header overflow: ' + JSON.stringify(b));
        if (viewport.width < 768) {
          const inputs = await page.locator('#citizen-main input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=file]), #citizen-main textarea').evaluateAll(nodes=>nodes.filter(el=>el.getClientRects().length).map(el=>({id:el.id, font:parseFloat(getComputedStyle(el).fontSize), left:el.getBoundingClientRect().left,right:el.getBoundingClientRect().right})));
          for(const input of inputs) assert.ok(input.font>=16 && input.left>=-1 && input.right<=viewport.width+1, path + ' mobile input: ' + JSON.stringify(input));
        }
        await page.screenshot({path:join(out,viewport.width+'x'+viewport.height+'-'+language+'-'+(path.slice(1)||'home')+'.png')});
      }
      if(viewport.width < 1280) {
        await page.goto(base, {waitUntil:'domcontentloaded'});
        await page.locator('[data-home-snapshot]').waitFor({state:'detached',timeout:15000});
        const trigger=page.locator('button[aria-controls="mobile-navigation-drawer"]');
        await trigger.click();
        const drawer=page.locator('#mobile-navigation-drawer');
        await drawer.waitFor({state:'visible'});
        const rect=await drawer.boundingBox();
        assert.ok(rect && rect.x>=-1 && rect.x+rect.width<=viewport.width+1 && rect.y+rect.height<=viewport.height+1, 'Drawer extends outside viewport '+JSON.stringify(rect));
        const close=drawer.locator('button').first();
        assert.equal(await close.evaluate(el=>document.activeElement===el),true,'Drawer receives focus');
        await page.keyboard.press('Shift+Tab');
        assert.equal(await drawer.locator('a').last().evaluate(el=>document.activeElement===el),true,'Drawer traps reverse tab');
        await page.keyboard.press('Escape');
        await drawer.waitFor({state:'detached'});
        assert.equal(await trigger.evaluate(el=>document.activeElement===el),true,'Escape restores focus');
      }
      assert.deepEqual(errors, [], 'Unhandled browser errors at '+viewport.width+' '+language);
      console.log('PASS '+viewport.width+'x'+viewport.height+' '+language+' — '+paths.length+' routes');
      await context.close();
    }
  }
  // Verify actual information-page navigation, with motion enabled, and browser history titles.
  for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
    for(const language of ['en','ur']){
      const context=await browser.newContext({viewport,serviceWorkers:'block',reducedMotion:'no-preference'});
      await context.addInitScript(lang=>{localStorage.setItem('preferred_language',lang);localStorage.setItem('awaaz_cookie_preferences_v1',JSON.stringify({version:1,choice:'essential',savedAt:Date.now()}));},language);
      const page=await context.newPage();
      const errors=[];
      page.on('pageerror',error=>errors.push(error.message));
      const aboutTitle=language==='ur'?'ہمارا تعارف — آوازِ عوام':'About Us — Awaaz-e-Awam';
      const contactTitle=language==='ur'?'ہم سے رابطہ — آوازِ عوام':'Contact Us — Awaaz-e-Awam';
      const aboutHeading=language==='ur'?'ہمارا تعارف':'ABOUT US.';
      const contactHeading=language==='ur'?'ہم سے رابطہ':'CONTACT US.';
      const expectInfo=async(heading,title)=>{
        await page.locator('#cinematic-page-title').filter({hasText:heading}).waitFor({state:'visible'});
        assert.equal(await page.title(),title,'Title must match committed page content');
      };
      await page.goto(base+'/about',{waitUntil:'domcontentloaded'});
      await expectInfo(aboutHeading,aboutTitle);
      await page.locator('article a[href="/contact"]').click();
      await page.waitForURL('**/contact');
      await expectInfo(contactHeading,contactTitle);
      await page.goBack();
      await page.waitForURL('**/about');
      await expectInfo(aboutHeading,aboutTitle);
      await page.goForward();
      await page.waitForURL('**/contact');
      await expectInfo(contactHeading,contactTitle);
      await page.locator('article a[href="/about"]').click();
      await page.waitForURL('**/about');
      await expectInfo(aboutHeading,aboutTitle);
      assert.deepEqual(errors,[],'Information route errors');
      console.log('PASS information navigation and browser titles '+viewport.width+' '+language);
      await context.close();
    }
  }
  // Reproduce a failed dynamic route download, then prove Try again fetches a fresh document.
  const recovery=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
  await recovery.addInitScript(()=>{localStorage.setItem('preferred_language','en');localStorage.setItem('awaaz_cookie_preferences_v1',JSON.stringify({version:1,choice:'essential',savedAt:Date.now()}));});
  const recoveryPage=await recovery.newPage();
  const failedChunk='**/assets/ComplaintTracker-*.js';
  let blocked=0;
  await recoveryPage.route(failedChunk,route=>{blocked++;return route.abort('failed');});
  await recoveryPage.goto(base+'/track',{waitUntil:'domcontentloaded'});
  await recoveryPage.getByRole('heading',{name:'Something went wrong.'}).waitFor({state:'visible'});
  assert.ok(blocked>0,'Route chunk failure actually injected');
  assert.equal(await recoveryPage.title(),'Track Your Complaint — Awaaz-e-Awam');
  assert.equal(await recoveryPage.getByRole('link',{name:'Back to home'}).getAttribute('href'),'/');
  await recoveryPage.unroute(failedChunk);
  await Promise.all([recoveryPage.waitForEvent('framenavigated',{predicate:frame=>frame===recoveryPage.mainFrame()}),recoveryPage.getByRole('button',{name:'Try again'}).click()]);
  await recoveryPage.locator('#tracking-number-input').waitFor({state:'visible'});
  assert.equal(await recoveryPage.getByRole('heading',{name:'Something went wrong.'}).count(),0);
  assert.equal(await recoveryPage.title(),'Track Your Complaint — Awaaz-e-Awam');
  console.log('PASS fresh document reload recovers failed route chunk');
  await recovery.close();
  // HOD and Officer selection plus Officer credentials, in both themes and responsive widths.
  for (const viewport of [{width:320,height:640},{width:390,height:844},{width:440,height:956},{width:768,height:1024},{width:1440,height:900}]) {
    for (const theme of ['light','dark']) {
      const context = await browser.newContext({viewport,reducedMotion:'reduce',hasTouch:viewport.width<768});
      await context.addInitScript(mode=>{localStorage.setItem('awaaz_dept_theme_mode',mode);localStorage.setItem('awaaz_cookie_preferences_v1',JSON.stringify({version:1,choice:'essential',savedAt:Date.now()}));},theme);
      const page=await context.newPage();
      const errors=[];
      page.on('pageerror',error=>errors.push(error.message));
      for(const role of ['head','officer']){
        const route='/department/'+role+'/login';
        for(const stage of role==='head'?['selection']:['selection','credentials']){
          await page.goto(base+route+(stage==='credentials'?'?dept=kmc':''),{waitUntil:'domcontentloaded'});
          const header=page.getByTestId('staff-login-header');
          await header.waitFor({state:'visible'});
          assert.equal(await header.getAttribute('data-stage'),stage);
          assert.equal(await header.getAttribute('data-staff-role'),role);
          assert.equal(await header.getAttribute('data-staff-theme'),theme);
          assert.equal(await header.locator('.staff-login-header__role').textContent(),role==='head'?'Department Head':'Field Officer');
          if(viewport.width<640){
            const stacked=await header.evaluate(el=>{const name=el.querySelector('.staff-login-header__name').getBoundingClientRect(), role=el.querySelector('.staff-login-header__role').getBoundingClientRect();return role.top>=name.bottom&&Math.abs(role.left-name.left)<1;});
            assert.equal(stacked,true,'Mobile role must sit under the brand');
          }
          const metrics=await header.evaluate(el=>{
            const nodes=[el.querySelector('.staff-login-header__brand'),el.querySelector('.staff-login-header__action'),el.querySelector('.staff-login-header__theme')];
            const bounds=nodes.map(node=>{const r=node.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};});
            const name=el.querySelector('.staff-login-header__name'), roleText=el.querySelector('.staff-login-header__role');
            return {bounds,textFits:[name,roleText].every(node=>node.scrollWidth<=node.clientWidth+1),overflow:document.documentElement.scrollWidth>innerWidth+2};
          });
          assert.equal(metrics.overflow,false,'Staff viewport overflow');
          assert.equal(metrics.textFits,true,'Staff brand or role clipped');
          const [brand,back,toggle]=metrics.bounds;
          for(const rect of metrics.bounds) assert.ok(rect.left>=0&&rect.right<=viewport.width+1&&rect.height>=44&&rect.width>=44,'Staff header target dimensions '+JSON.stringify(rect));
          assert.ok(brand.right<=back.left&&back.right<=toggle.left,'Staff header overlaps '+JSON.stringify(metrics));
          assert.ok(Math.abs((back.top+back.bottom)/2-(toggle.top+toggle.bottom)/2)<=1,'Staff actions vertically misaligned');
          const themeButton=header.getByRole('button',{name:theme==='light'?'Switch to dark mode':'Switch to light mode'});
          await themeButton.click();
          await header.getByRole('button',{name:theme==='light'?'Switch to light mode':'Switch to dark mode'}).waitFor();
          await header.getByRole('button',{name:theme==='light'?'Switch to light mode':'Switch to dark mode'}).click();
          await header.getByRole('button',{name:theme==='light'?'Switch to dark mode':'Switch to light mode'}).waitFor();
          await page.screenshot({path:join(out,'staff-'+role+'-'+stage+'-'+viewport.width+'-'+theme+'.png')});
          if(stage==='credentials'){
            await header.getByRole('button',{name:'Change department'}).click();
            await page.getByTestId('staff-department-selection-page').waitFor({state:'visible'});
          }else{
            assert.equal(await header.getByRole('link',{name:'Homepage'}).getAttribute('href'),'/');
          }
        }
      }
      // Verify every service department with the shared credential header on the supported device.
      if(viewport.width===440||viewport.width===1440){
        const role='officer';
        for(const dept of ['kmc','kelectric','kwsc','sswmb','gas','sbca']){
          await page.goto(base+'/department/'+role+'/login?dept='+dept,{waitUntil:'domcontentloaded'});
          const header=page.getByTestId('staff-login-header');
          await header.waitFor({state:'visible'});
          assert.equal(await header.getAttribute('data-stage'),'credentials');
          assert.equal(await header.getAttribute('data-staff-theme'),theme);
          assert.equal(await page.getByTestId(role==='head'?'hod-login-page':'officer-login-page').getAttribute('data-dept'),dept);
          const fits=await header.evaluate(el=>{
            const controls=Array.from(el.querySelectorAll('a,button')).map(node=>node.getBoundingClientRect());
            return controls.every((rect,i)=>rect.left>=0&&rect.right<=innerWidth+1&&rect.height>=44&&(i===0||controls[i-1].right<=rect.left));
          });
          assert.equal(fits,true,dept+' header overlap or clipping');
          await page.screenshot({path:join(out,'staff-'+role+'-'+dept+'-'+viewport.width+'-'+theme+'.png')});
        }
      }
      // HOD credential entry must retain the existing desktop gate and original header.
      await page.goto(base+'/department/head/login?dept=kmc',{waitUntil:'domcontentloaded'});
      await page.getByTestId(viewport.width<1024?'v20-desktop-required-screen':'hod-login-page').waitFor({state:'visible'});
      assert.equal(await page.getByTestId('staff-login-header').count(),0);
      assert.deepEqual(errors,[],'Staff browser errors');
      console.log('PASS staff login headers '+viewport.width+' '+theme+' — both selection screens and Officer credentials');
      await context.close();
    }
  }
  const fresh = await browser.newContext({viewport:{width:320,height:480},hasTouch:true,reducedMotion:'reduce'});
  const page=await fresh.newPage();
  await page.goto(base,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'Manage cookies'}).click();
  const modal=page.getByRole('dialog',{name:'Cookie preferences'});
  await modal.waitFor({state:'visible'});
  await page.screenshot({path:join(out,'320x480-cookie-dialog.png')});
  await modal.getByRole('button',{name:'Essential only'}).click();
  await modal.waitFor({state:'detached'});
  await fresh.close();
  console.log('PASS first-visit cookie settings at 320x480');
} finally {
  await browser?.close();
  server.kill('SIGTERM');
}
