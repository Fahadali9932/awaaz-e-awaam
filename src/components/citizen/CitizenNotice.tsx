import type { ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';

export function CitizenNotice({ tone = 'error', children, action }: { tone?: 'error' | 'success' | 'info'; children: ReactNode; action?: ReactNode }) {
  const Icon = tone === 'success' ? CheckCircle2 : tone === 'info' ? Info : AlertCircle;
  const style = tone === 'error' ? 'border-[#E1C8CB] bg-[#FCF6F6] text-[#681822]' : 'border-[#DEDAD5] bg-[#FAF9F7] text-[#45413D]';
  return <div role={tone === 'error' ? 'alert' : 'status'} className={'flex flex-wrap items-start gap-3 rounded-xl border p-4 text-sm leading-relaxed ' + style}>
    <Icon size={18} className="mt-0.5 shrink-0" aria-hidden="true"/>
    <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">{children}</div>
    {action}
  </div>;
}

export const retryClass = 'inline-flex min-h-11 items-center justify-center rounded-full border border-current px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2';
