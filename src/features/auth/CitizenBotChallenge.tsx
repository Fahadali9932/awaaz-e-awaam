import { useEffect,useRef,useState } from 'react';
import { createPortal } from 'react-dom';
import { citizenCookieSessionsEnabled } from '../../lib/portalSessionBoundary';
import { staffCookieSessionsEnabled } from '../../lib/staffSessionApi';
import { providerCaptchaEnabled,type BotProof } from '../../lib/botProof';

type Action='login'|'register'|'recover';
type Widget={render:(container:HTMLElement,options:Record<string,unknown>)=>string;remove:(id:string)=>void};
type Pending={action:Action;sitekey:string;resolve:(token:string)=>void;reject:(error:Error)=>void};
const citizenSitekey=import.meta.env.VITE_CITIZEN_TURNSTILE_SITE_KEY as string|undefined;
const staffSitekey=import.meta.env.VITE_STAFF_TURNSTILE_SITE_KEY as string|undefined;
const providerSitekey=import.meta.env.VITE_PROVIDER_TURNSTILE_SITE_KEY as string|undefined;
const getWidget=()=> (window as Window&{turnstile?:Widget}).turnstile;
let loading:Promise<Widget>|undefined;
function loadWidget():Promise<Widget>{
  const current=getWidget();if(current)return Promise.resolve(current);
  if(loading)return loading;
  loading=new Promise<Widget>((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';script.async=true;
    const timer=window.setTimeout(()=>{script.remove();reject(new Error('Security verification unavailable. Please try again.'));},15000);
    script.onload=()=>{window.clearTimeout(timer);const widget=getWidget();if(widget)resolve(widget);else{script.remove();reject(new Error('Security verification unavailable.'));}};
    script.onerror=()=>{window.clearTimeout(timer);script.remove();reject(new Error('Security verification unavailable.'));};
    // Warm the DNS/TLS connection on authentication pages, without a challenge token.
    if(!document.head.querySelector('link[data-awaaz-turnstile]')){
      const hint=document.createElement('link');hint.rel='preconnect';hint.href='https://challenges.cloudflare.com';hint.crossOrigin='anonymous';hint.dataset.awaazTurnstile='';document.head.append(hint);
    }
    document.head.append(script);
  }).catch(error=>{loading=undefined;throw error;});
  return loading;
}

export function useCitizenBotChallenge(isRTL:boolean,mode:'citizen'|'staff'='citizen'){
  const sitekey=mode==='staff'?staffSitekey:citizenSitekey;
  const enabled=mode==='staff'?staffCookieSessionsEnabled:citizenCookieSessionsEnabled;
  const [pending,setPending]=useState<Pending|null>(null);
  const [interactive,setInteractive]=useState(false);
  const active=useRef<Pending|null>(null);
  const container=useRef<HTMLDivElement>(null);
  const dialogRef=useRef<HTMLDivElement>(null);
  const settle=(token?:string)=>{
    const request=active.current;if(!request)return;
    active.current=null;setPending(null);setInteractive(false);
    if(token)request.resolve(token);
    else request.reject(new Error(isRTL?'سیکیورٹی تصدیق مکمل نہیں ہوئی۔ دوبارہ کوشش کریں۔':'Security verification was not completed. Please try again.'));
  };
  // Load the shared script while credentials are being entered; never pre-use or
  // reuse a challenge token. Each operation still renders its own action-bound widget.
  useEffect(()=>{if(enabled&&sitekey)void loadWidget().catch(()=>{/* submission can retry */});},[enabled,sitekey]);
  useEffect(()=>()=>{active.current?.reject(new Error('Verification cancelled.'));active.current=null;},[]);
  useEffect(()=>{
    if(!pending)return;
    let live=true,widgetId:string|undefined,widget:Widget|undefined;
    const timeout=window.setTimeout(()=>settle(),120000);
    void loadWidget().then(api=>{
      if(!live||!container.current)return;
      widget=api;
      widgetId=api.render(container.current,{
        sitekey:pending.sitekey,action:pending.action,theme:'light',size:'flexible',appearance:'interaction-only',
        'before-interactive-callback':()=>{if(live&&active.current===pending)setInteractive(true);},
        callback:(token:string)=>{if(live&&active.current===pending)settle(token);},
        'error-callback':()=>{if(live&&active.current===pending)settle();},
        'expired-callback':()=>{if(live&&active.current===pending)settle();},
        'timeout-callback':()=>{if(live&&active.current===pending)settle();},
      });
    }).catch(()=>{if(live&&active.current===pending)settle();});
    return()=>{live=false;window.clearTimeout(timeout);if(widget&&widgetId)widget.remove(widgetId);};
  },[pending]);
  // Only a real interactive challenge takes focus or blocks the page.
  useEffect(()=>{
    if(!pending||!interactive)return;
    const previous=document.activeElement as HTMLElement|null;
    dialogRef.current?.focus();
    const oldOverflow=document.body.style.overflow;document.body.style.overflow='hidden';
    const onKey=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();settle();}};
    document.addEventListener('keydown',onKey,true);
    return()=>{document.removeEventListener('keydown',onKey,true);document.body.style.overflow=oldOverflow;if(previous?.isConnected)previous.focus();};
  },[pending,interactive]);
  const verifyOne=(action:Action,key:string):Promise<string>=>{
    if(active.current)return Promise.reject(new Error('Security verification already in progress.'));
    return new Promise((resolve,reject)=>{const request={action,sitekey:key,resolve,reject};active.current=request;setInteractive(false);setPending(request);});
  };
  const verify=async(action:Action):Promise<BotProof|undefined>=>{
    if(!enabled)return undefined;
    if(!sitekey||providerCaptchaEnabled&&!providerSitekey)throw new Error('Security verification is not configured.');
    const edge=await verifyOne(action,sitekey);
    if(!providerCaptchaEnabled)return edge;
    const provider=await verifyOne(action,providerSitekey!);
    if(edge===provider)throw new Error('Independent security verification required.');
    return {edge,provider};
  };
  // Keep the official widget mounted at a normal size. Cloudflare's
  // interaction-only appearance handles noninteractive visibility; our
  // surrounding modal appears only when Cloudflare requests interaction.
  const dialog=pending?createPortal(<div className={interactive?'fixed inset-0 z-[10000] flex items-center justify-center bg-black/45 p-3':'fixed bottom-4 right-4 z-[10000] w-[min(360px,calc(100vw-2rem))] pointer-events-none'} dir={isRTL?'rtl':'ltr'}>
    <div ref={dialogRef} role={interactive?'dialog':undefined} aria-modal={interactive?true:undefined} aria-labelledby={interactive?'citizen-verification-title':undefined} tabIndex={interactive?-1:undefined} className={interactive?'w-full max-w-[420px] rounded-2xl border border-[#E5E1DE] bg-white p-5 shadow-xl pointer-events-auto':'w-full'}>
      {interactive&&<h2 id="citizen-verification-title" className="mb-4 text-lg font-bold text-[#141414]">{isRTL?'جاری رکھنے کے لیے تصدیق کریں':'Confirm you’re human'}</h2>}
      <div ref={container} className={interactive?'min-h-[70px] w-full':'w-full'}/>
      {interactive&&<button type="button" onClick={()=>settle()} className="mt-4 min-h-11 w-full rounded-xl border border-[#D9D5D1] text-sm font-semibold text-[#681822]">{isRTL?'منسوخ کریں':'Cancel'}</button>}
    </div>
  </div>,document.body):null;
  return {verify,dialog};
}
