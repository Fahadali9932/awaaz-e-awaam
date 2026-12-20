import { KARACHI_DEPARTMENTS } from '../../mocks/complaints';

/** Public-only presentation of a guest complaint. Never infer operational progress. */
export interface GuestTrackingRecord {
  found: boolean;
  public_status?: string;
  display_status?: string;
  public_category?: string;
  submitted_at?: string;
  updated_at?: string;
  public_updates?: Array<{ status: string; at: string; message: string; department?: string | null }>;
  is_multilabel?: boolean;
  public_work?: Array<{ department: string; assignedAt: string; deadline: string; status: string; serverNow: string; originalDeadline?:string; deadlineHistory?:Array<{previous:string;revised:string;at:string}> }>;
    public_issues?: Array<{
    department_name: string;
    department_id: string;
    status: string;
    display_status: string;
  }>;
}

export type TrackingStage =
  | 'received'
  | 'review'
  | 'assigned'
  | 'in_progress'
  | 'partial'
  | 'resolved'
  | 'rejected'
  | 'closed';

const normalizeStatus = (value?: string): string =>
  (value || '').toLowerCase().trim().replace(/[\s-]+/g, '_');

export function getTrackingStage(record: GuestTrackingRecord): TrackingStage {
  const status = normalizeStatus(record.public_status || record.display_status);
  if (['resolved', 'completed', 'complete'].includes(status)) return 'resolved';
  if (['partly_resolved', 'partially_resolved'].includes(status)) return 'partial';
  if (['in_progress', 'investigating', 'work_in_progress'].includes(status)) return 'in_progress';
  if (['assigned', 'accepted', 'routed', 'sent_to_department', 'pending_acceptance'].includes(status)) return 'assigned';
  if (['under_review', 'review', 'needs_review', 'awaiting_review', 'pending_review'].includes(status)) return 'review';
  if (status === 'rejected') return 'rejected';
  if (['closed', 'dismissed'].includes(status)) return 'closed';
  return 'received';
}

export function getTrackingCopy(stage: TrackingStage, urdu: boolean): { title: string; explanation: string; next: string } {
  const received = {
    en: ['Complaint received', 'Your complaint has been successfully registered.', 'You can follow its progress here. Updates will appear as they become available.'],
    ur: ['شکایت موصول ہو گئی', 'آپ کی شکایت کامیابی سے درج ہو گئی ہے۔', 'آپ یہاں اپنی شکایت کی پیش رفت دیکھ سکتے ہیں۔ نئی معلومات دستیاب ہوتے ہی ظاہر ہوں گی۔'],
  } as const;
  const copy = {
    received,
    review: received,
    assigned: {
      en: ['Sent to department', 'Your complaint has been routed to the responsible department. Work has not yet been confirmed as started.', 'The next update will show whether work has begun.'],
      ur: ['محکمے کو بھیج دی گئی', 'آپ کی شکایت متعلقہ محکمے کو بھیج دی گئی ہے۔ ابھی کام شروع ہونے کی تصدیق نہیں ہوئی۔', 'اگلی پیش رفت میں کام شروع ہونے کی معلومات ظاہر ہوں گی۔'],
    },
    in_progress: {
      en: ['Work in progress', 'The department has marked your complaint as in progress.', 'Check back for a resolution update.'],
      ur: ['کام جاری ہے', 'محکمے نے اطلاع دی ہے کہ شکایت پر کام جاری ہے۔', 'مسئلہ حل ہونے کی خبر کے لیے دوبارہ چیک کریں۔'],
    },
    partial: {
      en: ['Partially resolved', 'The department has recorded some work as completed, but the complaint is not fully resolved.', 'Check back for the remaining work update.'],
      ur: ['مسئلہ جزوی طور پر حل ہوا', 'محکمے نے کچھ کام مکمل ہونے کی اطلاع دی ہے، مگر مکمل حل کی تصدیق نہیں ہوئی۔', 'باقی کام کی پیش رفت کے لیے دوبارہ چیک کریں۔'],
    },
    resolved: {
      en: ['Marked resolved', 'The department has recorded this complaint as resolved.', 'See the latest department update for details, if available.'],
      ur: ['مسئلہ حل شدہ درج ہے', 'محکمے نے اس شکایت کو حل شدہ درج کیا ہے۔', 'مزید تفصیل کے لیے محکمانہ اپ ڈیٹ دیکھیں، اگر موجود ہو۔'],
    },
    rejected: {
      en: ['Complaint rejected', 'The department has recorded this complaint as rejected.', 'See any official updates for the reason or submit a new report if needed.'],
      ur: ['شکایت مسترد کر دی گئی', 'محکمے نے اس شکایت کو مسترد درج کیا ہے۔', 'وجہ کے لیے سرکاری اپ ڈیٹس دیکھیں یا ضرورت ہو تو نئی شکایت دیں۔'],
    },
    closed: {
      en: ['Complaint closed', 'This complaint has been closed. See the recorded update for the reason, if available.', 'You can submit a new complaint if the issue remains.'],
      ur: ['شکایت بند کر دی گئی', 'یہ شکایت بند کر دی گئی ہے۔ وجہ معلوم کرنے کے لیے درج شدہ پیش رفت دیکھیں۔', 'اگر مسئلہ باقی ہے تو نئی شکایت درج کر سکتے ہیں۔'],
    },
  } as const;
  const [title, explanation, next] = copy[stage][urdu ? 'ur' : 'en'];
  return { title, explanation, next };
}

/** Use the existing department translations only for confirmed public names. */
export function getTrackingDepartmentName(id: string | null | undefined, name: string, ur: boolean): string {
  const clean = name.trim();
  if (!ur) return clean;
  const key = (id || '').trim().toLowerCase();
  const known = Object.values(KARACHI_DEPARTMENTS).find(dept =>
    dept.id === key || dept.code.toLowerCase() === clean.toLowerCase() || dept.name.toLowerCase() === clean.toLowerCase());
  return known?.nameUrdu || clean;
}

/** A classifier suggestion is not an assignment. Hide names until routing is confirmed. */
function getConfirmedIssues(record: GuestTrackingRecord) {
  const stage = getTrackingStage(record);
  if (!['assigned', 'in_progress', 'partial', 'resolved'].includes(stage)) return [];
  return (record.public_issues || [])
    .filter(issue => issue.department_name?.trim() && ['assigned', 'accepted', 'routed', 'sent_to_department', 'pending_acceptance', 'in_progress', 'partly_resolved', 'partially_resolved', 'completed', 'resolved'].includes(normalizeStatus(issue.status)))
    .filter((issue, index, all) => all.findIndex(other => other.department_name.trim() === issue.department_name.trim()) === index)
    .slice(0, 2);
}

export function getConfirmedDepartments(record: GuestTrackingRecord, ur = false): string[] {
  return getConfirmedIssues(record).map(issue => getTrackingDepartmentName(issue.department_id, issue.department_name, ur));
}

/** Dispatch text uses persisted public assignments, never classifier suggestions. */
export function getDispatchLabel(record: GuestTrackingRecord, ur: boolean, eventDepartment?: string | null): string {
  let issues = getConfirmedIssues(record);
  if (eventDepartment?.trim()) {
    const key = eventDepartment.trim().toLowerCase();
    issues = issues.filter(issue => issue.department_id.toLowerCase() === key || issue.department_name.trim().toLowerCase() === key);
  }
  const target = issues.map(issue => getTrackingDepartmentName(issue.department_id, issue.department_name, ur)).join(ur ? ' اور ' : ' and ');
  return target ? (ur ? `شکایت ${target} کو بھیج دی گئی` : `Sent to ${target}`)
    : (ur ? 'متعلقہ محکمے کو بھیج دی گئی' : 'Sent to responsible department');
}

/** Distinguish actual field activity from dispatch; never imply completion based on elapsed time. */
export function getPublicWorkLabel(status: string, ur: boolean): string {
  const labels: Record<string,[string,string]> = {
    assigned:['Field officer assigned','فیلڈ افسر کو تفویض'],
    in_progress:['Field work in progress','فیلڈ میں کام جاری ہے'],
    pending_review:['Awaiting department verification','محکمانہ تصدیق کا انتظار'],
    returned:['Returned for further action','مزید کارروائی کے لیے واپس'],
    verified:['Work verified','کام کی تصدیق ہو گئی'],
    rejected:['Department task closed','محکمانہ کارروائی بند'],
  };
  return (labels[status] || ['Status update','صورتحال کی تازہ معلومات'])[ur?1:0];
}
export function getLifecycleCopy(record: GuestTrackingRecord, ur: boolean) {
  const stage = getTrackingStage(record);
  const generic = getTrackingCopy(stage,ur);
  const names = stage === 'assigned' ? getConfirmedDepartments(record, ur) : [];
  const target = names.join(ur ? ' اور ' : ' and ');
  const base = stage === 'assigned' ? { ...generic, title: getDispatchLabel(record, ur), explanation: target ? (ur ? `آپ کی شکایت ${target} کو بھیج دی گئی ہے۔ ابھی کام شروع ہونے کی تصدیق نہیں ہوئی۔` : `Your complaint has been routed to ${target}. Work has not yet been confirmed as started.`) : generic.explanation } : generic;
  if (normalizeStatus(record.public_status)==='accepted'&&!record.public_work?.length) return {title:ur?'محکمے نے قبول کیا':'Department accepted',explanation:ur?'محکمے نے شکایت قبول کر لی ہے۔':'The department has accepted your complaint. Field work has not been confirmed.',next:ur?'افسر کی تفویض یہاں ظاہر ہوگی۔':'Officer assignment will appear here when recorded.'};
  if (stage === 'review') return base;
  if (['resolved','partial','rejected','closed'].includes(stage)) return base;
  const issues = (record.public_issues || []).filter(i=>!['rejected','duplicate'].includes(i.status));
  const work = (record.public_work || []).filter(w=>w.status!=='rejected' && (!record.public_issues?.length || issues.some(i=>i.department_id===w.department)));
  const allVerified = work.length>0 && work.every(w=>w.status==='verified') &&
    issues.length>0 && issues.every(i=>['completed','resolved'].includes(i.status) && work.some(w=>w.department===i.department_id&&w.status==='verified'));
  if (allVerified) return {title:ur?'کام مکمل اور تصدیق شدہ':'Repair completed',explanation:ur?'محکمے نے کام کی تصدیق کر دی ہے۔':'The department has approved the completed work.',next:ur?'حتمی بندش شہری جائزے کے بعد ہوگی۔':'Review the evidence below. Formal closure follows the citizen review process.'};
  if (work.some(w=>w.status==='verified')) return {title:ur?'جزوی طور پر کام مکمل':'Partially resolved',explanation:ur?'کچھ کام کی تصدیق ہو چکی ہے۔':'Some departmental work is verified; remaining work is not complete.',next:ur?'باقی کام جاری ہے۔':'Remaining work will appear here.'};
  if (work.length && work.every(w=>w.status==='pending_review')) return {title:getPublicWorkLabel('pending_review',ur),explanation:ur?'کام کی تکمیل کی رپورٹ موصول ہوئی ہے۔':'Work submitted for review.',next:ur?'محکمہ تصدیق کرے گا۔':'Department review.'};
  if (work.some(w=>w.status==='returned')) return {title:getPublicWorkLabel('returned',ur),explanation:ur?'مزید کارروائی درکار ہے۔':'The department has requested further action.',next:ur?'اگلی تصدیق شدہ پیش رفت یہاں ظاہر ہوگی۔':'Further progress will appear here once recorded.'};
  if (work.some(w=>w.status==='in_progress')) return {title:getPublicWorkLabel('in_progress',ur),explanation:base.explanation,next:base.next};
  if (work.some(w=>w.status==='assigned')) return {title:ur?'فیلڈ افسر کو تفویض':'Assigned to field officer',explanation:ur?'محکمے نے شکایت فیلڈ افسر کو تفویض کر دی ہے۔':'The department has assigned your complaint to a field officer.',next:ur?'کام شروع ہونے کی تصدیق یہاں ظاہر ہوگی۔':'Work commencement will appear here when confirmed.'};
  return base;
}
