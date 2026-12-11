import { LinkGuestComplaint } from '../../components/citizen/LinkGuestComplaint';
import { CitizenNotice, retryClass } from '../../components/citizen/CitizenNotice';
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { useLanguage } from '../../context/LanguageContext';
import {
  PenTool,
  FolderOpen,
  AlertCircle,
  Search,
  ChevronDown,
  Link2,
} from 'lucide-react';
import { complaintService } from '../../services';
import type { Complaint } from '../../types';
import { ComplaintFolder } from '../../components/citizen/ComplaintFolder';
import { ComplaintDetailModal } from '../../components/citizen/ComplaintDetailModal';
import { citizenCookieSessionsEnabled } from '../../lib/portalSessionBoundary';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';

export interface CitizenDashboardProps {
  isDevHarness?: boolean;
  /** Explicit fictional records; never populated from live services in the development harness. */
  demoComplaints?: readonly Complaint[];
}

export const CitizenDashboard: React.FC<CitizenDashboardProps> = ({ isDevHarness = false, demoComplaints }) => {
  const { language, isRTL } = useLanguage();
  const navigate=useNavigate();
  const ur = language === 'ur';

  const [complaints, setComplaints] = useState<Complaint[]>(() =>
    isDevHarness ? (demoComplaints?.filter((record) => record.isDemonstration === true) ?? []) : []
  );
  const [awaitingReview,setAwaitingReview]=useState<Set<string>>(new Set());
  const [loadError, setLoadError] = useState(false);
  const [isLoading, setIsLoading] = useState(!isDevHarness);
  const [selectedComplaint, setSelectedComplaint] = useState<Complaint | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  // Search, Filter, Sort state
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'under_review' | 'in_progress' | 'partly_resolved' | 'resolved' | 'rejected'>('all');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');


  const refreshRunning=useRef(false);
  const loadComplaints = useCallback(async (silent = false) => {
    if(refreshRunning.current)return;
    refreshRunning.current=true;
    if (!silent) setIsLoading(true);
    if (isDevHarness) {
      // A demo must never read live Supabase data or browser-stored complaints,
      // even if the developer happens to be signed in to a real project.
      setComplaints(demoComplaints?.filter((record) => record.isDemonstration === true) ?? []);
      if (!silent) setIsLoading(false);
      refreshRunning.current=false;
      return;
    }
    try {
      const data = await complaintService.getCitizenComplaints();
      setComplaints(data);
      setLoadError(false);
      if(isSupabaseConfigured()&&supabase){
        const ids=data.filter(c=>!c.isDemonstration&&['assigned','accepted','in_progress'].includes(c.status)).map(c=>c.id);
        const found=new Set<string>();let complete=true;
        try{for(let i=0;i<ids.length;i+=100){const r=await supabase.rpc('v50_citizen_review_status',{p_complaints:ids.slice(i,i+100)});if(r.error||!Array.isArray(r.data)){complete=false;break;}for(const id of r.data)if(typeof id==='string')found.add(id);}
        if(complete)setAwaitingReview(found);}catch{/* keep last confirmed review state */}
      }
    } catch {
      setLoadError(true);
    } finally {
      refreshRunning.current=false;
      if (!silent) {
        setIsLoading(false);
      }
    }
  }, [isDevHarness, demoComplaints]);

  useEffect(() => {
    // No Realtime connections, background polling or local-storage reads in
    // the unauthenticated, development-only demonstration page.
    if (isDevHarness) return;
    loadComplaints();

    let channel: any = null;
    if (!citizenCookieSessionsEnabled && isSupabaseConfigured() && supabase) {
      channel = supabase
        .channel('citizen-complaints-live')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'complaints' },
          () => loadComplaints(true)
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'complaint_timeline_events' },
          () => loadComplaints(true)
        )
        .subscribe();
    }

    let lastFocusRefresh=0;
    const handleFocus=()=>{if(document.visibilityState==='hidden'||Date.now()-lastFocusRefresh<1500)return;lastFocusRefresh=Date.now();void loadComplaints(true);};
    window.addEventListener('focus', handleFocus);window.addEventListener('online',handleFocus);document.addEventListener('visibilitychange',handleFocus);
    const intervalId = setInterval(() => {if(document.visibilityState!=='hidden')void loadComplaints(true);}, citizenCookieSessionsEnabled?10000:3000);

    return () => {
      if (channel && supabase) {
        supabase.removeChannel(channel);
      }
      window.removeEventListener('focus', handleFocus);window.removeEventListener('online',handleFocus);document.removeEventListener('visibilitychange',handleFocus);
      clearInterval(intervalId);
    };
  }, [loadComplaints, isDevHarness]);

  // Accurate counts derived strictly from genuine records
  const stats = useMemo(() => {
    return {
      total: complaints.length,
      pending: complaints.filter(
        (c) => c.status === 'assigned' || c.status === 'submitted' || c.status === 'under_review'
      ).length,
      inProgress: complaints.filter((c) => c.status === 'accepted' || c.status === 'in_progress').length,
      resolved: complaints.filter((c) => c.status === 'resolved').length,
      partial: complaints.filter((c)=>c.status==='partly_resolved').length,
      rejected: complaints.filter((c)=>c.status==='rejected').length,
    };
  }, [complaints]);

  // Filtered & Sorted complaint list
  const filteredComplaints = useMemo(() => {
    return complaints
      .filter((c) => {
        if (statusFilter === 'under_review') {
          return c.status === 'submitted' || c.status === 'assigned' || c.status === 'under_review';
        }
        if (statusFilter === 'in_progress') {
          return c.status === 'accepted' || c.status === 'in_progress';
        }
        if (statusFilter === 'partly_resolved') return c.status==='partly_resolved';
        if (statusFilter === 'resolved') {
          return c.status === 'resolved';
        }
        if (statusFilter === 'rejected') {
          return c.status === 'rejected';
        }
        return true;
      })
      .filter((c) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        const refMatch = (c.referenceNumber || '').toLowerCase().includes(q);
        const titleMatch = (c.title || '').toLowerCase().includes(q);
        const descMatch = (c.description || '').toLowerCase().includes(q);
        return refMatch || titleMatch || descMatch;
      })
      .sort((a, b) => {
        const timeA = new Date(a.submittedAt).getTime();
        const timeB = new Date(b.submittedAt).getTime();
        return sortOrder === 'newest' ? timeB - timeA : timeA - timeB;
      });
  }, [complaints, statusFilter, searchQuery, sortOrder]);

  const filters=[
    {id:'all',label:ur?'تمام':'All',count:stats.total},
    {id:'under_review',label:ur?'زیر التوا':'Pending',count:stats.pending},
    {id:'in_progress',label:ur?'زیرِ کارروائی':'In Progress',count:stats.inProgress},
    {id:'partly_resolved',label:ur?'جزوی حل':'Partially resolved',count:stats.partial},
    {id:'resolved',label:ur?'حل شدہ':'Resolved',count:stats.resolved},
    {id:'rejected',label:ur?'مسترد':'Rejected',count:stats.rejected},
  ] as const;
  const resetFilters=()=>{setSearchQuery('');setStatusFilter('all');};
  return <div dir={isRTL?'rtl':'ltr'} className="mx-auto w-full max-w-[1080px] space-y-6 text-start font-ui">
    {isDevHarness&&<div role="status" aria-label="Demonstration mode notice" className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950"><AlertCircle className="mt-0.5 size-5 shrink-0"/><div><p className="text-sm font-bold">{ur?'آزمائشی نمائش — فرضی ڈیٹا':'Demonstration Harness — Fictional / Test Data Only'}</p><p className="mt-1 text-xs leading-relaxed">{ur?'یہ اسکرین صرف تعلیمی نمائش کے لیے ہے۔ یہ کوئی تصدیق شدہ سیشن نہیں ہے اور نہ ہی حقیقی شہری کا ڈیٹا ہے۔':'This workspace is isolated for university academic demonstration. It does not represent an authenticated Supabase user session and displays local fictional test data only.'}</p></div></div>}
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div className="min-w-0"><h1 aria-label={ur?'آپ کی شکایات':'My Complaints - Your Complaints'} className="font-display text-[clamp(2rem,4vw,2.8rem)] font-black leading-[1.1] tracking-tight text-[#141414]">{ur?'میری شکایات':'My Complaints'}</h1><p className="mt-2 text-sm text-[#625D58] sm:text-base">{ur?'اپنی شکایات کی پیش رفت دیکھیں۔':'Follow the progress of your submitted complaints.'}</p></div>
      <Button onClick={()=>navigate('/submit')} variant="primary" size="md" leftIcon={<PenTool className="size-4"/>} className="min-h-12 shrink-0 whitespace-nowrap px-5 text-sm font-bold">{ur?'شکایت درج کریں':!isLoading&&!complaints.length?'Write Complaint':'New Complaint'}</Button>
    </header>
    {loadError&&<CitizenNotice action={<button type="button" className={retryClass} onClick={()=>void loadComplaints()}>{ur?'دوبارہ کوشش کریں':'Try again'}</button>}>{ur?'شکایات کی تازہ معلومات دستیاب نہیں۔':'Could not retrieve the latest complaints. Please try again.'}</CitizenNotice>}
    {isLoading&&!complaints.length?<div role="status" aria-label={ur?'شکایات لوڈ ہو رہی ہیں…':'Loading complaints…'} aria-busy="true" className="space-y-4 motion-safe:animate-pulse"><div className="h-20 rounded-[18px] border border-[#E8E4DF] bg-white"/><div className="space-y-4 rounded-[18px] border border-[#E8E4DF] bg-white p-5"><div className="h-3 w-36 max-w-full rounded bg-[#E8E4DF]"/><div className="h-5 w-2/3 rounded bg-[#E8E4DF]"/><div className="h-3 w-4/5 rounded bg-[#F0EDE9]"/></div></div>:complaints.length>0?<div className="space-y-4">
      <section aria-label={ur?'شکایات کے فلٹرز':'Complaint filters'} className="rounded-[20px] border border-[#DEDAD5] bg-white px-4 sm:px-6">
        <div className="flex flex-wrap gap-1 border-b border-[#E9E5E0] py-2.5">
          {filters.map(f=><button key={f.id} type="button" aria-label={f.label} aria-pressed={statusFilter===f.id} onClick={()=>setStatusFilter(f.id)} className={`inline-flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#681822] sm:text-sm ${statusFilter===f.id?'bg-[#681822] text-white':'text-[#514A43] hover:bg-[#F6F3F0]'}`}><span>{f.label}</span><span aria-hidden="true" className={`tabular-nums text-[11px] ${statusFilter===f.id?'text-white/85':'text-[#77716B]'}`}>{f.count}</span></button>)}
        </div>
        <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1"><Search aria-hidden="true" className={`absolute top-1/2 size-4 -translate-y-1/2 text-[#77716B] ${isRTL?'right-4':'left-4'}`}/><input type="search" aria-label={ur?'شکایات تلاش کریں':'Search complaints'} value={searchQuery} onChange={e=>setSearchQuery(e.target.value)} placeholder={ur?'حوالہ نمبر یا عنوان سے تلاش کریں…':'Search by reference or title…'} className={`min-h-12 w-full rounded-xl border border-[#DEDAD5] bg-[#FAF9F7] py-3 text-sm placeholder:text-[#77716B] focus:border-[#681822] focus:outline-none focus:ring-1 focus:ring-[#681822] ${isRTL?'pr-11 pl-4':'pl-11 pr-4'}`}/></div>
          <select value={sortOrder} onChange={e=>setSortOrder(e.target.value as 'newest'|'oldest')} aria-label={ur?'ترتیب دیں':'Sort complaints'} className="min-h-12 w-full rounded-xl border border-[#DEDAD5] bg-white px-4 text-sm font-medium text-[#141414] focus:border-[#681822] focus:outline-none sm:w-40"><option value="newest">{ur?'تازہ ترین پہلے':'Newest First'}</option><option value="oldest">{ur?'پرانی پہلے':'Oldest First'}</option></select>
        </div>
      </section>
      {filteredComplaints.length>0?<div className="grid grid-cols-1 gap-3 sm:gap-4">{filteredComplaints.map(c=><ComplaintFolder key={c.id} complaint={c} awaitingReview={awaitingReview.has(c.id)} onClick={()=>{setSelectedComplaint(c);setIsDetailOpen(true);}}/>)}</div>:<div className="rounded-[20px] border border-[#DEDAD5] bg-white p-9 text-center"><FolderOpen className="mx-auto mb-3 size-7 text-[#681822]"/><h2 className="text-lg font-bold">{ur?'کوئی شکایت نہیں ملی':'No matching complaints found'}</h2><p className="mt-2 text-sm text-[#625D58]">{ur?'تلاش یا فلٹر تبدیل کریں۔':'Try a different search or filter.'}</p><button type="button" onClick={resetFilters} className="mt-3 min-h-11 rounded-lg px-4 text-sm font-semibold text-[#681822] hover:bg-[#F6EEEC] focus-visible:outline-2">{ur?'فلٹرز ختم کریں':'Reset filters'}</button></div>}
    </div>:loadError?null:<div className="rounded-[20px] border border-[#DEDAD5] bg-white px-6 py-12 text-center sm:py-16"><div className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-[#F7F3F1] text-[#681822]"><FolderOpen className="size-7 stroke-[1.5]"/></div><h2 className="text-xl font-bold tracking-tight sm:text-2xl">{ur?'ابھی کوئی شکایت نہیں۔':'No complaints yet.'}</h2><p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#625D58]">{ur?'ابھی آپ کے اکاؤنٹ سے کوئی شکایت منسلک نہیں ہے۔':'No complaint is linked to this account yet.'}</p></div>}
    {!isDevHarness&&isSupabaseConfigured()&&<details open={!isLoading&&!complaints.length&&!loadError} className="group rounded-xl border border-[#DEDAD5] bg-white px-4 py-2"><summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-lg text-sm font-semibold text-[#681822] focus-visible:outline-2 focus-visible:outline-[#681822] [&::-webkit-details-marker]:hidden"><Link2 className="size-4 shrink-0" aria-hidden="true"/><span className="min-w-0 flex-1">{ur?'پہلے سے درج شکایت منسلک کریں':'Link a previously submitted complaint'}</span><ChevronDown className="size-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true"/></summary><div className="border-t border-[#E9E5E0] py-3"><LinkGuestComplaint ur={ur} onLinked={()=>void loadComplaints()}/></div></details>}
    {selectedComplaint&&<ComplaintDetailModal isOpen={isDetailOpen} complaint={complaints.find(c=>c.id===selectedComplaint.id)||selectedComplaint} onClose={()=>{setIsDetailOpen(false);setSelectedComplaint(null);}}/>}
  </div>;
};
