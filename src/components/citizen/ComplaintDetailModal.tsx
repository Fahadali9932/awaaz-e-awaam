import React from 'react';
import { type Complaint } from '../../types';
import { formatDateOnly } from '../../utils/dateFormatter';
import { useLanguage } from '../../context/LanguageContext';
import {
  X,
  MapPin,
  Building2,
  Copy,
  Check,
  FileText,
  Calendar,
} from 'lucide-react';
import { KARACHI_DEPARTMENTS } from '../../mocks/complaints';
import { CitizenProofPanel } from './CitizenProofPanel';
import { CitizenWorkStatus } from './CitizenWorkStatus';
import { CitizenProgress } from './CitizenProgress';
import { getLifecycleCopy, type GuestTrackingRecord } from '../../features/citizen/guestTrackingPresentation';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';

interface ComplaintDetailModalProps {
  complaint: Complaint | null;
  isOpen: boolean;
  onClose: () => void;
}

export const ComplaintDetailModal: React.FC<ComplaintDetailModalProps> = ({
  complaint,
  isOpen,
  onClose,
}) => {
  const { language } = useLanguage();
  const ur = language === 'ur';
  const [copiedRef, setCopiedRef] = React.useState(false);

  React.useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const [original, setOriginal] = React.useState<{ id: string; text: string } | null>(null);
  const [originalState, setOriginalState] = React.useState<'idle' | 'loading' | 'unavailable'>('idle');
  React.useEffect(() => {
    setOriginal(null);
    setOriginalState('idle');
    if (!isOpen || !complaint || complaint.isDemonstration || !isSupabaseConfigured() || !supabase) return;
    const client = supabase;
    const id = complaint.id;
    let active = true;
    setOriginalState('loading');
    void (async () => {
      try {
        const { data: auth } = await client.auth.getUser();
        if (!auth.user || auth.user.id !== complaint.citizenId) throw new Error('Owner required');
        const { data, error } = await client.from('complaint_citizen_private').select('raw_description').eq('complaint_id', id).maybeSingle();
        if (error || typeof data?.raw_description !== 'string' || !data.raw_description.trim()) throw new Error('Original unavailable');
        if (active) { setOriginal({ id, text: data.raw_description }); setOriginalState('idle'); }
      } catch { if (active) setOriginalState('unavailable'); }
    })();
    return () => { active = false; };
  }, [isOpen, complaint?.id, complaint?.citizenId, complaint?.isDemonstration]);

  const [progress,setProgress] = React.useState<{id:string;record:GuestTrackingRecord}|null>(null);
  const [progressStale,setProgressStale]=React.useState(false);
  const [progressRefresh,setProgressRefresh]=React.useState(false);
  const refreshProgress=React.useRef<()=>void>(()=>{});
  React.useEffect(()=>{
    setProgress(null);setProgressStale(false);setProgressRefresh(false);
    if(!isOpen||!complaint||complaint.isDemonstration||!isSupabaseConfigured()||!supabase)return;
    const client=supabase,id=complaint.id;
    let active=true,running=false;
    async function load(){
      if(!active||running)return;running=true;setProgressRefresh(true);
      try{const {data,error}=await client.rpc('v42_owner_complaint_progress',{p_complaint:id});if(error||!data?.found)throw new Error('Unavailable');if(active){setProgress({id,record:data});setProgressStale(false);}}
      catch{if(active)setProgressStale(true);}finally{running=false;if(active)setProgressRefresh(false);}
    }
    refreshProgress.current=()=>void load();
    void load();
    const poll=setInterval(()=>{if(document.visibilityState!=='hidden')void load();},15000);
    const focus=()=>void load();window.addEventListener('focus',focus);
    return()=>{active=false;clearInterval(poll);window.removeEventListener('focus',focus);refreshProgress.current=()=>{};};
  },[isOpen,complaint?.id,complaint?.isDemonstration]);

  if (!isOpen || !complaint) return null;
  const currentProgress=progress?.id===complaint.id?progress.record:null;
  const fallbackProgress:GuestTrackingRecord={found:true,public_status:complaint.status,submitted_at:complaint.submittedAt,updated_at:complaint.updatedAt,public_updates:[{status:'submitted',at:complaint.submittedAt,message:'Complaint received'},...(complaint.timeline||[]).filter(e=>e.status!=='submitted').map(e=>({status:e.status,at:e.timestamp,message:e.title}))]};

  const formattedDate = formatDateOnly(complaint.submittedAt, language);

  const handleCopyRef = async () => {
    try {
      await navigator.clipboard.writeText(complaint.referenceNumber);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 2000);
    } catch {}
  };

  // Helper for department names
  const getDepartmentNames = (): string[] => {
    if (['submitted','under_review'].includes(currentProgress?.public_status||complaint.status)) return [];
    if (complaint.assignedDepartmentIds && complaint.assignedDepartmentIds.length > 0) {
      return complaint.assignedDepartmentIds.map((id) => {
        const d = KARACHI_DEPARTMENTS[id];
        return ur ? d?.nameUrdu || d?.name || id.toUpperCase() : d?.name || id.toUpperCase();
      });
    }
    if (
      complaint.assignedDepartmentId &&
      complaint.assignedDepartmentId !== 'unassigned' &&
      complaint.assignedDepartmentId.toLowerCase() !== 'municipal triage'
    ) {
      const d = KARACHI_DEPARTMENTS[complaint.assignedDepartmentId];
      const name = ur
        ? d?.nameUrdu || complaint.assignedDepartmentName || d?.name || complaint.assignedDepartmentId.toUpperCase()
        : complaint.assignedDepartmentName || d?.name || complaint.assignedDepartmentId.toUpperCase();
      return [name];
    }
    return [];
  };

  const assignedDepartments = getDepartmentNames();

  // Status Badge Configuration
  const getStatusBadge = (status: Complaint['status']) => {
    switch (status) {
      case 'resolved':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
            <span>{ur ? 'حل شدہ' : 'Resolved'}</span>
          </span>
        );
      case 'partly_resolved':
        return <span className="inline-flex rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-bold text-blue-800">{ur?'جزوی حل':'Partially resolved'}</span>;
      case 'submitted':
        return <span className="inline-flex rounded-full border px-3 py-1 text-xs font-bold">{ur?'شکایت موصول':'Complaint received'}</span>;
      case 'in_progress':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-800 border border-blue-200">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />
            <span>{ur ? 'زیرِ کارروائی' : 'In Progress'}</span>
          </span>
        );
      case 'accepted':
        return <span className="inline-flex rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-bold text-blue-800">{ur?'محکمے نے قبول کیا':'Department accepted'}</span>;
      case 'assigned':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-600" />
            <span>{ur ? 'محکمانہ قبولیت کا منتظر' : 'Awaiting Department Acceptance'}</span>
          </span>
        );
      case 'rejected':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-800 border border-rose-200">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-600" />
            <span>{ur ? 'مسترد شدہ' : 'Rejected'}</span>
          </span>
        );
      case 'under_review':
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-600" />
            <span>{ur ? 'شکایت موصول' : 'Complaint received'}</span>
          </span>
        );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5 bg-[#141414]/60 backdrop-blur-xs animate-in fade-in duration-200 text-start"
      role="dialog"
      aria-modal="true"
      aria-labelledby="complaint-details-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl bg-white border-2 border-[#E5E3E0] rounded-[20px] sm:rounded-[24px] shadow-2xl overflow-hidden flex flex-col max-h-[94dvh] sm:max-h-[90dvh]">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 px-5 sm:px-7 py-5 border-b border-[#E5E3E0] bg-[#FAF9F7]">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold text-[#681822]">
                {complaint.referenceNumber}
              </span>
              <button
                type="button"
                onClick={handleCopyRef}
                className="p-1 rounded text-[#88827A] hover:text-[#141414] transition cursor-pointer"
                title={ur ? 'حوالہ نمبر کاپی کریں' : 'Copy reference number'}
                aria-label={ur ? 'حوالہ نمبر کاپی کریں' : 'Copy reference number'}
              >
                {copiedRef ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
              <span className="text-[#D9D3CC]">•</span>
              {currentProgress?.public_work?.length&&currentProgress.public_work.every(w=>w.status==='pending_review')&&['assigned','accepted','in_progress'].includes(currentProgress.public_status||'')?<span className="inline-flex rounded-full border px-3 py-1 text-xs font-bold">{getLifecycleCopy(currentProgress,ur).title}</span>:getStatusBadge((currentProgress?.public_status||complaint.status) as Complaint['status'])}
            </div>

            <h2
              id="complaint-details-title"
              className="font-display font-black text-2xl sm:text-3xl text-[#141414] leading-tight tracking-tight pt-2"
            >
              {complaint.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-[#88827A] hover:text-[#141414] hover:bg-[#E5E3E0]/50 transition cursor-pointer shrink-0"
            aria-label={ur ? 'بند کریں' : 'Close case file'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-5 sm:p-7 space-y-5 overflow-y-auto font-ui text-base">
          <CitizenProgress key={complaint.id} record={currentProgress||fallbackProgress} ur={ur} stale={progressStale} refresh={progressRefresh} onRefresh={!complaint.isDemonstration&&isSupabaseConfigured()?()=>refreshProgress.current():undefined}/>
          {!complaint.isDemonstration && <CitizenWorkStatus key={complaint.id} complaintId={complaint.id} />}
          {/* Section 1: Complaint Information */}
          <div className="space-y-3">
            <h3 className="text-sm sm:text-base font-black tracking-wide text-[#681822] flex items-center gap-2">
              <Calendar className="w-3.5 h-3.5" />
              <span>{ur ? 'معلوماتِ شکایت' : 'Complaint Information'}</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 p-4 sm:p-5 rounded-xl bg-[#FAF9F7] border-2 border-[#E5E3E0]">
              <div>
                <span className="block text-sm text-[#645C55] font-bold">
                  {ur ? 'تاریخِ اندراج' : 'Submitted Date'}
                </span>
                <span className="font-bold text-[#141414] text-base sm:text-lg mt-1 block">
                  {formattedDate}
                </span>
              </div>

              <div>
                <span className="block text-sm text-[#645C55] font-bold">
                  {ur ? 'مقامِ واقعہ' : 'Incident Location'}
                </span>
                <span className="font-bold text-[#141414] text-base sm:text-lg mt-1 block flex items-center gap-2">
                  <MapPin className="w-3.5 h-3.5 text-[#681822] shrink-0" />
                  <span>
                    {complaint.locality}, {complaint.district}
                  </span>
                </span>
              </div>

              <div className="sm:col-span-2 pt-2 border-t border-[#EAE7E2]">
                <span className="block text-sm text-[#645C55] font-bold mb-2">
                  {ur ? 'متعلقہ بلدیاتی محکمہ' : 'Responsible Department'}
                </span>
                {assignedDepartments.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {assignedDepartments.map((deptName, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-[#D9D3CC] px-4 py-2 font-bold text-base text-[#141414]"
                      >
                        <Building2 className="w-3.5 h-3.5 text-[#681822]" />
                        <span>{deptName}</span>
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-base text-[#625D58] leading-relaxed">
                    {ur
                      ? 'آپ کی شکایت درج ہو گئی ہے۔ مزید معلومات دستیاب ہوتے ہی یہاں ظاہر ہوں گی۔'
                      : 'Your complaint has been registered. Further updates will appear here when available.'}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Section 2: Your Complaint */}
          <div className="space-y-2">
            <h3 className="text-sm sm:text-base font-black tracking-wide text-[#681822] flex items-center gap-2">
              <FileText className="w-3.5 h-3.5" />
              <span>{ur ? 'آپ کی شکایت' : 'Your Complaint'}</span>
              <span className="text-[11px] font-normal text-[#88827A]">
                {original?.id === complaint.id ? (ur ? 'اصل بیان' : 'Original statement') : (ur ? 'محفوظ شکایت کی تفصیل' : 'Saved complaint description')}
              </span>
            </h3>

            <div className="p-4 sm:p-5 rounded-xl bg-[#FAF9F7] border-2 border-[#E5E3E0]">
              <p className="text-base sm:text-lg text-[#141414] leading-[1.75] whitespace-pre-wrap font-sans">
                {original?.id === complaint.id ? original.text : complaint.description}
              </p>
            </div>
          </div>

          {originalState === 'loading' && <p role="status" className="text-xs text-[#625D58]">{ur ? 'اصل شکایت حاصل کی جا رہی ہے۔' : 'Loading your original complaint…'}</p>}
          {originalState === 'unavailable' && <p className="text-xs text-[#625D58]">{ur ? 'اصل بیان دستیاب نہیں۔ محفوظ تفصیل دکھائی گئی ہے۔' : 'The original statement is unavailable. The saved description is shown instead.'}</p>}

          {!complaint.isDemonstration&&<CitizenProofPanel key={complaint.id} complaintId={complaint.id} />}

        </div>

        {/* Modal Footer */}
        <div className="px-6 sm:px-8 py-4 border-t border-[#E5E3E0] bg-[#FAF9F7] flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-10 rounded-xl border border-[#D9D3CC] bg-white px-5 text-xs font-bold text-[#141414] hover:bg-[#F2EFEA] transition cursor-pointer"
          >
            {ur ? 'بند کریں' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
};
