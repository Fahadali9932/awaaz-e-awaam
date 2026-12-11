import React from 'react';

// A local heuristic, not a claim of entropy or a breached-password lookup.
export function assessPassword(value:string):0|1|2|3 {
  if(!value)return 0;
  const lower=value.toLowerCase();
  if(value.length<8||/^(?:password|qwerty|123456|letmein|admin|welcome|iloveyou|pakistan|awaaz)(?:[0-9!@#$%^&*._-]*)$/i.test(value)||/(.)\1{4,}/.test(lower))return 1;
  const types=[/[a-z]/,/[A-Z]/,/\d/,/[^A-Za-z0-9\s]/].filter(pattern=>pattern.test(value)).length;
  if(value.length>=14&&types>=3)return 3;
  if(value.length>=10&&types>=2)return 2;
  return 1;
}
export const PasswordStrength:React.FC<{password:string;isRTL?:boolean}>=({password,isRTL=false})=>{
  const score=assessPassword(password);
  if(!score)return null;
  const labels=isRTL?['','کمزور','درمیانہ','مضبوط']:['','Weak','Moderate','Strong'];
  const colors=['','bg-[#A83339]','bg-[#936713]','bg-[#39754E]'];
  return <div className="mt-2 space-y-1" aria-live="polite">
    <div className="flex items-center justify-between gap-2 text-xs"><span className="text-[#625D58]">{isRTL?'پاس ورڈ کی مضبوطی':'Password strength'}</span><span className="font-semibold text-[#282424]">{labels[score]}</span></div>
    <div className="grid grid-cols-3 gap-1" aria-hidden="true">{[1,2,3].map(n=><span key={n} className={'h-1 rounded-full '+(score>=n?colors[score]:'bg-[#E5E1DE]')}/>)}</div>
    <p className="text-xs text-[#625D58]">{isRTL?'منفرد اور طویل پاس ورڈ استعمال کریں۔':'Use a long, unique password you have not used elsewhere.'}</p>
  </div>;
};
