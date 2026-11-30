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
  const paths = ['/', '/submit', '/track', '/login', '/register', '/account'];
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
