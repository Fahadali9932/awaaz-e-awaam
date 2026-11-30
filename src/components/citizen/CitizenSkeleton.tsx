import type { ReactNode } from 'react';
import { useLanguage } from '../../context/LanguageContext';

export type CitizenSkeletonKind = 'home' | 'information' | 'form' | 'auth' | 'account' | 'dashboard' | 'tracking' | 'map';

function Bar({ className = '' }: { className?: string }) {
  return <div className={'rounded-md bg-[#E9E5E0] ' + className} />;
}

export function CitizenLoadingRegion({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return <div aria-busy="true" className={className}>
    <p role="status" className="sr-only">{label}</p>
    <div aria-hidden="true" className="motion-safe:animate-pulse">{children}</div>
  </div>;
}

export function ComplaintListSkeleton({ label }: { label: string }) {
  return <CitizenLoadingRegion label={label} className="w-full" >
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 rounded-[24px] border border-[#E5E3E0] bg-white p-4 sm:grid-cols-4 sm:p-6">
        {[0,1,2,3].map(i => <div key={i} className="space-y-3 p-3"><Bar className="h-4 w-24 max-w-full" /><Bar className="h-8 w-12" /></div>)}
      </div>
      <div className="flex flex-wrap gap-3"><Bar className="h-12 min-w-[140px] flex-1" /><Bar className="h-12 w-40 max-w-full" /></div>
      <div className="grid gap-5 lg:grid-cols-2">{[0,1].map(i => <div key={i} className="space-y-4 rounded-2xl border border-[#E5E3E0] bg-white p-5"><Bar className="h-3 w-28"/><Bar className="h-6 w-4/5"/><Bar className="h-4 w-full"/><Bar className="h-4 w-2/3"/><Bar className="h-8 w-24 rounded-full"/></div>)}</div>
    </div>
  </CitizenLoadingRegion>;
}

export function TrackingResultSkeleton({ label }: { label: string }) {
  return <CitizenLoadingRegion label={label} className="mt-5" >
    <div className="space-y-4 rounded-[22px] border border-[#E1D4D2] bg-[#FAF6F5] p-5 sm:p-7">
      <Bar className="h-4 w-40 max-w-full"/><Bar className="h-8 w-3/5"/><Bar className="h-4 w-full"/><Bar className="h-4 w-4/5"/>
      <div className="space-y-2 rounded-xl border border-[#E4DEDA] bg-white p-4"><Bar className="h-4 w-32"/><Bar className="h-4 w-4/5"/></div>
    </div>
  </CitizenLoadingRegion>;
}

export function CitizenInlineSkeleton({ label }: { label: string }) {
  return <CitizenLoadingRegion label={label} className="mt-3 w-full"><div className="space-y-2 rounded-xl border border-[#E5E1DE] bg-[#FAF9F7] p-3"><Bar className="h-3 w-2/3"/><Bar className="h-3 w-1/3"/></div></CitizenLoadingRegion>;
}

export function CitizenPageSkeleton({ kind }: { kind: CitizenSkeletonKind }) {
  const { isRTL } = useLanguage();
  const label = isRTL ? 'صفحہ لوڈ ہو رہا ہے…' : 'Loading page…';
  if (kind === 'dashboard') return <div className="w-full space-y-8"><CitizenLoadingRegion label={label}><div className="space-y-3 border-b border-[#D9D3CC] pb-6"><Bar className="h-10 w-64 max-w-full"/><Bar className="h-4 w-96 max-w-full"/></div></CitizenLoadingRegion><ComplaintListSkeleton label={isRTL ? 'شکایات لوڈ ہو رہی ہیں…' : 'Loading complaints…'}/></div>;
  const wide = kind === 'home' || kind === 'map' || kind === 'information';
  const frame = kind === 'auth' ? 'max-w-[540px]' : wide ? 'max-w-[1180px]' : 'max-w-[900px]';
  return <CitizenLoadingRegion label={label} className={'mx-auto w-full px-4 py-8 sm:px-8 sm:py-12 ' + frame}>
    <div className="space-y-4">
      <Bar className="h-4 w-28"/><Bar className="h-10 w-3/5 max-w-full"/><Bar className="h-4 w-4/5"/>
      <div className="space-y-5 rounded-[22px] border border-[#DEDAD5] bg-white p-5 sm:p-8">
        {kind === 'home' || kind === 'map' ? <Bar className="h-[280px] w-full sm:h-[420px]"/> : kind === 'information' ? <div className="space-y-4">{[0,1,2,3,4,5].map(i => <Bar key={i} className={'h-4 ' + (i % 3 === 2 ? 'w-2/3' : 'w-full')}/>)}</div> : kind === 'account' ? <><div className="flex items-center gap-4"><Bar className="h-14 w-14 shrink-0 rounded-full"/><Bar className="h-5 w-40 max-w-full"/></div>{[0,1,2,3,4,5].map(i => <div key={i} className="flex items-center justify-between gap-4 border-t border-[#E9E5E0] py-3"><Bar className="h-4 w-1/4"/><Bar className="h-5 w-1/2"/></div>)}</> : <>{Array.from({length:kind === 'tracking' ? 1 : 3},(_,i) => <div key={i} className="space-y-2"><Bar className="h-4 w-24"/><Bar className="h-12 w-full rounded-xl"/></div>)}<Bar className="h-12 w-full rounded-xl"/></>}
      </div>
    </div>
  </CitizenLoadingRegion>;
}
