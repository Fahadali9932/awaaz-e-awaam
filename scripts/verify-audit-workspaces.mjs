import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile, unlink } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { join } from 'node:path';

const require = createRequire(join(process.env.BROWSER_TEST_TOOLS,'package.json'));
const { chromium }=require('playwright');
const origin='http://127.0.0.1:4174';
const html='audit-browser-fixture.html', entry='audit-browser-fixture.tsx';
const output='browser-verification';
await mkdir(output,{recursive:true});
let browser,server;
try {
 await writeFile(html,'<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module" src="/audit-browser-fixture.tsx"></script></body></html>',{flag:'wx'});
 await writeFile(entry,`import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import './src/index.css';
import './src/features/department/v20-atmospheric.css';
import {CitizenProgress} from './src/components/citizen/CitizenProgress';
import {HodRequests} from './src/features/department/components/v19/HodRequests';
import {OfficerWorkList} from './src/features/department/components/v19/work/OfficerWorkList';
import {ParallaxComplaintList} from './src/features/department/components/v19/ParallaxComplaintList';
import './src/features/department/v19-unified.css';
import './src/features/department/components/v19/complaint-operations.css';
import {OfficerPerformanceView} from './src/features/department/components/v19/OfficerPerformanceView';
const now=new Date().toISOString(), due=new Date(Date.now()+24*3600000).toISOString(), proposed=new Date(Date.now()+48*3600000).toISOString();
const orders=[{id:'fixture-active',department_id:'kmc',anchor_complaint_id:'ref-001',case_label:'Road repair',officer_id:'fixture-officer',assigned_by:'fixture-head',assigned_at:now,started_at:now,due_at:due,effective_deadline_at:due,original_due_at:due,status:'in_progress',assigned_duration_hours:24,extension_requested_due_at:proposed,extension_reason:'Additional repair material required',instructions:'Inspect road'},{id:'fixture-review',department_id:'kmc',anchor_complaint_id:'ref-002',case_label:'Drain repair',officer_id:'fixture-officer',assigned_by:'fixture-head',assigned_at:now,started_at:now,due_at:due,status:'pending_review',assigned_duration_hours:24}];
const citizen={found:true,public_status:'partly_resolved',public_issues:[{department_id:'kmc',department_name:'Roads',status:'completed',display_status:'Completed'},{department_id:'kwsc',department_name:'Water',status:'in_progress',display_status:'In progress'}],public_work:[{department:'kmc',assignedAt:now,deadline:due,serverNow:now,status:'verified'},{department:'kwsc',assignedAt:now,deadline:due,serverNow:now,status:'in_progress'}],submitted_at:new Date(Date.now()-8*3600000).toISOString(),public_updates:['work_verified','evidence_submitted','work_started','officer_assigned','accepted','assigned','submitted'].map((status,i)=>({status,at:new Date(Date.now()-(i+1)*3600000).toISOString(),message:'Recorded'}))};
const receiptOnly={found:true,public_status:'under_review',submitted_at:now,updated_at:now,public_updates:[{status:'submitted',at:now,message:'Received'},{status:'under_review',at:now,message:'Internal routing review'},{status:'submitted',at:now,message:'Duplicate receipt'}]};
function Fixture(){
 const [rows,setRows]=useState(orders),[selected,setSelected]=useState(''),[failed,setFailed]=useState(false);
 const params=new URLSearchParams(location.search), view=params.get('view'), ur=params.get('lang')==='ur';
 const [theme,setTheme]=useState(params.get('theme')||'dark');
 const complaintItems=[{id:'review-fixture',referenceNumber:'REF-REVIEW-001',heading:'Water supply disruption',publicLocation:'District East',priority:'high',status:'Needs review',submittedAt:'12 Dec'},{id:'normal-fixture',referenceNumber:'REF-NEW-002',heading:'Road repair requested',publicLocation:'District South',priority:'normal',status:'Unassigned',submittedAt:'12 Dec'}] as const;
 return <main dir={ur?'rtl':'ltr'} className={view==='citizen'?'':'v20-dept-root'} data-theme={theme} style={{width:'100%',maxWidth:1200,boxSizing:'border-box',padding:12,margin:'auto',minHeight:'100vh',background:view==='citizen'?'white':theme==='light'?'#fff':'#181818',color:view==='citizen'||theme==='light'?'#161616':'#eee'}}>
 {view==='staff-complaints'?<><button type="button" onClick={()=>setTheme(t=>t==='dark'?'light':'dark')}>Toggle theme</button><ParallaxComplaintList items={complaintItems.map(item=>({...item}))} onSelectItem={item=>setSelected(item.id)}/><output aria-label="Selected complaint">{selected}</output></>:view==='citizen'?<CitizenProgress record={params.get('receipt')==='1'?receiptOnly:citizen} ur={ur}/>:view==='hod'?<><label><input type="checkbox" checked={failed} onChange={e=>setFailed(e.target.checked)}/>Simulate database failure</label><HodRequests departmentId="kmc" orders={rows as any} officers={[] as any} onChanged={()=>{}} onDecide={async(id,approve)=>{if(failed)throw new Error('Fixture failure');setRows(prev=>prev.map(o=>o.id===id?{...o,extension_requested_due_at:null,...(approve?{effective_deadline_at:proposed}:{})}:o));}}/></>:view==='scorecard'?<OfficerPerformanceView departmentCode="KMC" departmentName="Roads" officer={null} orders={[]} warningsUnavailable/>:<><OfficerWorkList orders={orders as any} complaints={[]} onSelectOrder={setSelected}/><output aria-label="Selected work">{selected}</output></>}
 </main>;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);`,{flag:'wx'});
 server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','4174','--strictPort'],{stdio:'inherit',env:{...process.env,VITE_SUPABASE_URL:'',VITE_SUPABASE_ANON_KEY:''}});
 for(let i=0;i<60;i++){try{if((await fetch(origin+'/'+html)).ok)break;}catch{}if(i===59)throw Error('Isolated browser fixture server unavailable');await new Promise(r=>setTimeout(r,500));}
 browser=await chromium.launch({headless:true});
 for(const width of [320,390,768,1440]){
  const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
  await context.route('**/*',route=>route.request().url().startsWith(origin)?route.continue():route.abort());
  const page=await context.newPage();const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const visit=async(view,extra='')=>page.goto(origin+'/'+html+'?view='+view+extra,{waitUntil:'domcontentloaded'});
  const fits=async(name)=>{assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false,name+' horizontal overflow '+width);await page.screenshot({path:join(output,'audit-'+name+'-'+width+'.png')});};
  await visit('citizen','&receipt=1');
  await page.getByRole('heading',{name:'Complaint received',exact:true}).waitFor();
  assert.equal(await page.getByRole('listitem').count(),1,'Single citizen receipt milestone');
  assert.equal(await page.getByText('Internal routing review',{exact:true}).count(),0);
  assert.equal(await page.getByRole('button',{name:/Show all/}).count(),0);
  await fits('citizen-receipt');
  await visit('citizen');
  await page.getByRole('heading',{name:'Partially resolved'}).waitFor();
  assert.equal(await page.getByText('Work verified',{exact:true}).count(),1);
  assert.equal(await page.getByText('Field work in progress',{exact:true}).count(),1);
  await page.getByRole('button',{name:'Show all 7 updates'}).click();
  assert.equal(await page.getByRole('listitem').count(),7);await fits('citizen');
  await visit('citizen','&lang=ur');await page.getByRole('region',{name:'شکایت کی پیش رفت'}).waitFor();await fits('citizen-urdu');
  await visit('staff-complaints');
  const reviewCard=page.getByRole('button',{name:'Complaint REF-REVIEW-001: Water supply disruption'});
  await reviewCard.waitFor();
  for(const mode of ['dark','light','dark']){
   if(await page.locator('main').getAttribute('data-theme')!==mode)await page.getByRole('button',{name:'Toggle theme'}).click();
   await page.locator('main[data-theme="'+mode+'"]').waitFor();
   // Computed contrast against the actual opaque card/badge surface, not a screenshot estimate.
   const measurements=await reviewCard.evaluate(card=>{
    const rgb=value=>(value.match(/[\d.]+/g)||[]).slice(0,3).map(Number);
    const luminance=([r,g,b])=>[r,g,b].map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
    const ratio=(fg,bg)=>{const a=luminance(rgb(fg)),b=luminance(rgb(bg));return(Math.max(a,b)+.05)/(Math.min(a,b)+.05);};
    const bg=getComputedStyle(card).backgroundColor;
    const selectors=['.v20-ref-num','.v20-card-title','.v20-card-date','.staff-complaint-status','.v20-priority-badge'];
    return {bg,border:getComputedStyle(card).borderInlineStartWidth,opacity:getComputedStyle(card).opacity,ratios:selectors.map(selector=>{const el=card.querySelector(selector),cs=getComputedStyle(el);const backdrop=cs.backgroundColor==='rgba(0, 0, 0, 0)'?bg:cs.backgroundColor;return{selector,foreground:cs.color,background:backdrop,ratio:ratio(cs.color,backdrop)};})};
   });
   for(const metric of measurements.ratios)assert.ok(metric.ratio>=4.5,'Contrast '+mode+' '+JSON.stringify(metric));
   assert.equal(measurements.border,'3px','Review boundary retained');
   assert.equal(measurements.opacity,'1','No faded operational text');
   await fits('staff-complaints-'+mode);
  }
  await reviewCard.focus();await page.keyboard.press('Enter');assert.equal(await page.locator('output').textContent(),'review-fixture');
  await visit('officer');
  await page.getByRole('button',{name:'Awaiting verification (1)'}).click();
  await page.getByTestId('officer-work-card-fixture-review').waitFor();
  assert.equal(await page.getByTestId('officer-work-card-fixture-active').count(),0);
  await page.getByTestId('open-complaint-btn-fixture-review').focus();await page.keyboard.press('Enter');
  assert.equal(await page.locator('output').textContent(),'fixture-review');await fits('officer');
  await visit('scorecard');await page.getByTestId('v19-officer-performance').waitFor();await page.getByText('Warning records are temporarily unavailable.',{exact:true}).waitFor();await fits('scorecard');
  // The production HOD gate is desktop-only; exercise both supported desktop themes.
  if(width===1440){for(const theme of ['light','dark']){
   await visit('hod','&theme='+theme);
   await page.getByRole('heading',{name:'Requests'}).waitFor();
   await page.getByRole('checkbox',{name:'Simulate database failure'}).check();
   await page.getByRole('button',{name:'Approve',exact:true}).click();
   await page.getByText('Decision could not be confirmed. Refresh and try again.').waitFor();
   await page.getByRole('checkbox',{name:'Simulate database failure'}).uncheck();
   await page.getByRole('button',{name:'Approve',exact:true}).click();
   await page.getByText('New deadline approved.').waitFor();
   await page.getByText('No pending deadline requests.').waitFor();await fits('hod-'+theme);
  }}
  assert.deepEqual(errors,[],'Unhandled fixture browser errors at '+width);
  await context.close();
  console.log('PASS integrated workspace components at '+width+'px');
 }
} finally {
 await browser?.close();server?.kill('SIGTERM');
 await unlink(html).catch(()=>{});await unlink(entry).catch(()=>{});
}
