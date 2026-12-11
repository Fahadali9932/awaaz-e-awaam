const controlSelector='button,[role="button"],input[type="button"],input[type="submit"],input[type="reset"],a[href]';
export function getEnabledPressTarget(target:EventTarget|null):HTMLElement|null{
 if(!(target instanceof Element))return null;
 const control=target.closest<HTMLElement>(controlSelector);
 if(!control||control.matches(':disabled')||control.closest('[aria-disabled="true"],[inert]')||control.matches('a:not([href])'))return null;
 return control;
}
export function installPressFeedback(doc:Document=document):()=>void{
 const onClick=(event:MouseEvent)=>{
  if(!event.isTrusted||event.button!==0)return;
  const control=getEnabledPressTarget(event.target);if(!control)return;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(!reduced&&typeof control.animate==='function'){
   try{control.animate([{scale:'0.97'},{scale:'1.01',offset:.55},{scale:'1'}],{duration:150,easing:'ease-out'});}catch{/* CSS active feedback remains available. */}
  }
  const touch=('pointerType' in event && event.pointerType==='touch')||window.matchMedia('(pointer: coarse) and (hover: none)').matches;
  if(touch&&!reduced&&typeof navigator.vibrate==='function'){try{navigator.vibrate(10);}catch{/* Unsupported device or browser. */}}
 };
 doc.addEventListener('click',onClick,true);
 return()=>doc.removeEventListener('click',onClick,true);
}
