import React from 'react';
import { type Complaint } from '../../types';
import { formatDateOnly } from '../../utils/dateFormatter';
import { useLanguage } from '../../context/LanguageContext';
import { ArrowRight, ArrowLeft, Clock, MapPin, Building2 } from 'lucide-react';
import { KARACHI_DEPARTMENTS } from '../../mocks/complaints';

interface ComplaintFolderProps {
  complaint: Complaint;
  awaitingReview?: boolean;
  onClick: () => void;
  className?: string;
}

export const ComplaintFolder: React.FC<ComplaintFolderProps> = ({
  complaint,
  awaitingReview=false,
  onClick,
  className = '',
}) => {
  const { language, isRTL } = useLanguage();
  const ur = language === 'ur';
  const formattedDate = formatDateOnly(complaint.submittedAt, language);

  const getStatusBadge = (status: Complaint['status']) => {
    switch (status) {
      case 'resolved':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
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
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />
            <span>{ur ? 'زیرِ کارروائی' : 'In Progress'}</span>
          </span>
        );
      case 'accepted':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />
            <span>{ur ? 'قبول شدہ' : 'Accepted'}</span>
          </span>
        );
      case 'assigned':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-600" />
            <span>{ur ? 'قبولیت کا منتظر' : 'Pending Acceptance'}</span>
          </span>
        );
      case 'rejected':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-600" />
            <span>{ur ? 'مسترد شدہ' : 'Rejected'}</span>
          </span>
        );
      case 'under_review':
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-600" />
            <span>{ur ? 'شکایت موصول' : 'Complaint received'}</span>
          </span>
        );
    }
  };

  // Determine friendly department display
  const getDepartmentLabel = (): string => {
    if (['submitted','under_review'].includes(complaint.status)) return '';
    if (complaint.assignedDepartmentIds && complaint.assignedDepartmentIds.length > 0) {
      return complaint.assignedDepartmentIds
        .map((id) => {
          const d = KARACHI_DEPARTMENTS[id];
          return ur ? d?.nameUrdu || d?.code || id.toUpperCase() : d?.code || d?.name || id.toUpperCase();
        })
        .join(ur ? ' اور ' : ' & ');
    }
    if (
      complaint.assignedDepartmentId &&
      complaint.assignedDepartmentId !== 'unassigned' &&
      complaint.assignedDepartmentId.toLowerCase() !== 'municipal triage'
    ) {
      const d = KARACHI_DEPARTMENTS[complaint.assignedDepartmentId];
      return ur
        ? d?.nameUrdu || complaint.assignedDepartmentName || d?.code || complaint.assignedDepartmentId.toUpperCase()
        : d?.code || complaint.assignedDepartmentName || d?.name || complaint.assignedDepartmentId.toUpperCase();
    }
    return '';
  };

  const departmentLabel = getDepartmentLabel();
  const locationLabel=Array.from(new Set([complaint.locality,complaint.district].map(x=>String(x??'').trim()).filter(x=>x&&!/^(not identified|unknown|unidentified|not available|n\/a|undefined|null)$/i.test(x)))).join(', ');

  return (
    <div
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick();
        }
      }}
      className={`group cursor-pointer text-start rounded-[18px] bg-white border border-[#DEDAD5] p-4 sm:p-6 transition-colors hover:border-[#681822]/50 outline-none focus-visible:ring-2 focus-visible:ring-[#681822] ${className}`}
      aria-label={`Complaint ${complaint.referenceNumber}: ${complaint.title}`}
    >
      {/* Top Meta Line: Reference, Dept & Status */}
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <span className="min-w-0 max-w-full break-all font-mono text-xs font-medium text-[#681822] sm:break-normal">
            #{complaint.referenceNumber}
          </span>
          {departmentLabel&&<span className="inline-flex min-w-0 items-center gap-1.5 rounded-md bg-[#F5F2EF] px-2 py-1 text-xs font-medium text-[#5A554E]">
            <Building2 className="w-3.5 h-3.5 text-[#88827A]" />
            <span className="min-w-0 break-words">{departmentLabel}</span>
          </span>}
        </div>

        {awaitingReview&&['assigned','accepted','in_progress'].includes(complaint.status)?<span className="inline-flex rounded-full border border-[#D9D3CC] px-3 py-1 text-xs font-bold text-[#514A45]">{ur?'تصدیق کا انتظار':'Awaiting verification'}</span>:getStatusBadge(complaint.status)}
      </div>

      {/* Main Content: Title & Preview */}
      <div className="py-4 space-y-2">
        <h3 className="font-ui font-bold text-lg sm:text-[20px] leading-snug text-[#141414] tracking-tight group-hover:text-[#681822] transition-colors">
          {complaint.title}
        </h3>
        <p className="text-sm text-[#5A554E] line-clamp-2 leading-relaxed">
          {complaint.description}
        </p>
      </div>

      {/* Footer Meta & Call-To-Action */}
      <div className="pt-3 border-t border-[#F2EFEA] flex flex-wrap items-center justify-between gap-4 text-sm text-[#645C55]">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          {locationLabel&&<span className="inline-flex min-w-0 items-center gap-1 text-[#5A554E] font-medium">
            <MapPin className="w-3.5 h-3.5 text-[#681822] shrink-0" />
            <span className="truncate max-w-[150px] sm:max-w-[220px]">
              {locationLabel}
            </span>
          </span>}
          <span className="inline-flex items-center gap-1 text-xs">
            <Clock className="w-3.5 h-3.5 text-[#88827A]" />
            <span>{formattedDate}</span>
          </span>
        </div>

        <div className="inline-flex items-center gap-1 font-semibold text-sm text-[#681822] group-hover:underline">
          <span>{ur ? 'تفصیلات دیکھیں' : 'View Details'}</span>
          <span className="sr-only">Open Case</span>
          {isRTL ? (
            <ArrowLeft className="w-3.5 h-3.5 transition-transform duration-200 group-hover:-translate-x-1" />
          ) : (
            <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-1" />
          )}
        </div>
      </div>
    </div>
  );
};
