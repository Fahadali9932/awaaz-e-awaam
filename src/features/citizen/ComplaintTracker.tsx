import { CitizenNotice } from '../../components/citizen/CitizenNotice';
import { reserveLocalAttempt, rateLimitMessage } from './security';
import { classifyCitizenFailure } from './reliability';
import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Clock3, FolderOpen, RotateCcw, Search, ShieldCheck } from 'lucide-react';
import { Button } from '../../components/common/Button';
import { useLanguage } from '../../context/LanguageContext';
import { complaintService } from '../../services';
import { fetchGuestNarrative } from './guestNarrative';
import {
  getConfirmedDepartments,
  getTrackingCopy,
  getTrackingStage,
  type GuestTrackingRecord,
} from './guestTrackingPresentation';

const formatTrackingNumber = (input: string) =>
  (input.replace(/\D/g, '').slice(0, 24).match(/.{1,4}/g) || []).join(' ');

const formatDate = (value?: string) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

export const ComplaintTracker: React.FC = () => {
  const { language, isRTL } = useLanguage();
  const ur = language === 'ur';
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [trackingNumber, setTrackingNumber] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [record, setRecord] = useState<GuestTrackingRecord | null>(null);
  const [narrative, setNarrative] = useState<string | null>(null);
  const [narrativeBusy, setNarrativeBusy] = useState(false);
  const [narrativeError, setNarrativeError] = useState('');
  const receiptRef = useRef('');
  const narrativeRequest = useRef(0);
  const resetNarrative = () => { narrativeRequest.current++; setNarrative(null); setNarrativeBusy(false); setNarrativeError(''); };
  const resetResult = () => { receiptRef.current = ''; setRecord(null); resetNarrative(); };
  const openNarrative = async () => {
    if (!receiptRef.current || narrativeBusy) return;
    const request = ++narrativeRequest.current;
    const receipt = receiptRef.current;
    setNarrativeBusy(true); setNarrativeError('');
    try {
      const result = await fetchGuestNarrative(receipt);
      if (request !== narrativeRequest.current || receiptRef.current !== receipt) return;
      if (result === null) throw new Error('Unavailable');
      setNarrative(result);
    } catch {
      if (request === narrativeRequest.current) setNarrativeError(ur ? 'اصل شکایت ابھی دستیاب نہیں۔ دوبارہ کوشش کریں۔' : 'Complaint text is currently unavailable. Please try again.');
    } finally { if (request === narrativeRequest.current) setNarrativeBusy(false); }
  };
  const [now,setNow] = useState(Date.now());
  useEffect(() => {
    if (!record?.public_work?.length) return;
    const server = Date.parse(record.public_work[0].serverNow);
    const offset = Number.isFinite(server) ? server - Date.now() : 0;
    setNow(Date.now()+offset);
    const timer = setInterval(() => setNow(Date.now()+offset),1000);
    return () => clearInterval(timer);
  },[record]);
  const attempts = useRef<number[]>([]);
  const autoLookupHandled = useRef(false);
  const inFlight = useRef(false);

  const lookup = async (input: string) => {
    if (inFlight.current) return;
    const digits = input.replace(/\D/g, '');
    if (digits.length !== 24) {
      setError(ur ? 'مکمل 24 ہندسوں کا ٹریکنگ نمبر درج کریں۔' : 'Enter all 24 digits from your receipt.');
      return;
    }
    const attempt = reserveLocalAttempt(attempts.current, Date.now());
    attempts.current = attempt.attempts;
    if (!attempt.allowed) {
      setError(rateLimitMessage(ur, attempt.retryAfter));
      return;
    }
    inFlight.current = true;
    setLoading(true);
    setError('');
    resetResult();
    receiptRef.current = digits;
    try {
      const result = await complaintService.trackGuestComplaint(digits);
      if (receiptRef.current !== digits) return;
      if (result?.found) setRecord(result);
      else setError(result?.error || (ur ? 'یہ ٹریکنگ نمبر نہیں ملا۔ دوبارہ چیک کریں۔' : 'We could not find this complaint. Check the number and try again.'));
    } catch (cause) {
      setError(classifyCitizenFailure(cause) === 'offline' ? (ur ? 'انٹرنیٹ کنکشن چیک کریں۔' : 'Check your internet connection.') : (ur ? 'ابھی ریکارڈ دستیاب نہیں۔ کچھ دیر بعد کوشش کریں۔' : 'Unable to check status right now. Please try again later.'));
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  };

  // Backward-compatible links and receipt navigation, but never leave secrets in the URL.
  useEffect(() => {
    if (autoLookupHandled.current) return;
    autoLookupHandled.current = true;
    const fromReceipt = (location.state as { trackingNumber?: string } | null)?.trackingNumber;
    const fromLegacyUrl = searchParams.get('code');
    if (fromLegacyUrl) window.history.replaceState({}, '', window.location.pathname);
    const candidate = fromReceipt || fromLegacyUrl;
    if (candidate) {
      setTrackingNumber(formatTrackingNumber(candidate));
      if (/^\d{24}$/.test(candidate.replace(/\s/g, ''))) void lookup(candidate);
    }
    // Only run on mount: subsequent input must never trigger automatic requests.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onChange = (input: string) => {
    resetResult();
    setNotice('');
    setError('');
    if (/^(KHI-|CLM-)/i.test(input.trim())) {
      setTrackingNumber('');
      setNotice(ur ? 'براہ کرم رسید پر موجود 24 ہندسوں کا نجی ٹریکنگ نمبر استعمال کریں۔' : 'Use the private 24-digit tracking number from your receipt, not a case reference or claim code.');
      return;
    }
    setTrackingNumber(formatTrackingNumber(input));
  };

  useEffect(() => {
    const digits = trackingNumber.replace(/\D/g, '');
    if (!record?.found || digits.length !== 24 || receiptRef.current !== digits) return;
    let active = true;
    const timer = setInterval(async () => {
      if (inFlight.current || document.visibilityState === 'hidden') return;
      inFlight.current = true;
      try { const fresh = await complaintService.trackGuestComplaint(digits); if (active && receiptRef.current === digits && fresh.found) setRecord(fresh); }
      catch { /* Preserve the last confirmed snapshot on transient failures. */ }
      finally { inFlight.current = false; }
    }, 30000);
    return () => { active = false; clearInterval(timer); };
  }, [record?.found, trackingNumber]);

  const stage = record ? getTrackingStage(record) : 'received';
  const copy = stage === 'in_progress' && record?.public_work?.length
    ? { title: ur ? 'فیلڈ افسر کو تفویض' : 'Assigned to field officer', explanation: ur ? 'محکمے نے شکایت فیلڈ افسر کو تفویض کر دی ہے۔' : 'The department has assigned the complaint to a field officer.', next: ur ? 'تصدیق شدہ پیش رفت یہاں دکھائی جائے گی۔' : 'The department will confirm completion after reviewing the evidence.' }
    : getTrackingCopy(stage, ur);
  const departments = record ? getConfirmedDepartments(record) : [];

  return (
    <main className="civic-kinetic-page w-full px-4 py-8 sm:py-12" dir={isRTL ? 'rtl' : 'ltr'}>
      <div className="mx-auto w-full max-w-[800px] rounded-[28px] border border-[#E3DED9] bg-white p-5 shadow-[0_24px_70px_rgba(35,21,21,0.065)] sm:p-9">
        <div className="flex items-center gap-3 border-b border-[#EBE7E3] pb-6">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-[#FAF1F2] text-[#681822]">
            <FolderOpen className="size-6" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.13em] text-[#681822]">Awaaz-e-Awam</p>
            <p className="text-sm font-semibold text-[#544C47]">{ur ? 'نجی شکایت ٹریکنگ' : 'Private complaint tracking'}</p>
          </div>
        </div>

        <div className="mb-7 pt-7">
          <h1 className="font-display text-[clamp(1.8rem,5vw,2.5rem)] font-black leading-tight tracking-tight text-[#171717]">
            {ur ? 'اپنی شکایت ٹریک کریں' : 'Track Your Complaint'}
          </h1>
          <p className="mt-2 text-base leading-relaxed text-[#544C47]">
            {ur ? 'رسید سے اپنا 24 ہندسوں کا نجی ٹریکنگ نمبر درج کریں۔ اکاؤنٹ کی ضرورت نہیں۔' : 'Enter the private 24-digit number on your receipt. No account needed.'}
          </p>
        </div>

        {!record ? (
          <form onSubmit={(event) => { event.preventDefault(); void lookup(trackingNumber); }} className="space-y-5">
            <div>
              <label htmlFor="tracking-number-input" className="mb-2 block text-sm font-extrabold text-[#262020]">
                {ur ? '24 ہندسوں کا ٹریکنگ نمبر' : '24-digit tracking number'}
              </label>
              <input
                id="tracking-number-input"
                dir="ltr"
                value={trackingNumber}
                onChange={(event) => onChange(event.target.value)}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                spellCheck={false}
                maxLength={29}
                required
                placeholder="0000 0000 0000 0000 0000 0000"
                aria-describedby="tracking-help"
                className="w-full min-h-[66px] rounded-2xl border-2 border-[#C9C0BA] bg-white px-2 py-4 font-mono sm:px-4 text-[clamp(0.95rem,3.5vw,1.4rem)] font-black tracking-normal sm:tracking-[0.07em] text-[#151515] placeholder:font-bold placeholder:text-[#716961] focus:border-[#681822] focus:outline-none focus:ring-4 focus:ring-[#681822]/10 sm:px-5"
              />
              <p id="tracking-help" className="mt-2 flex items-start gap-2 text-sm font-medium leading-relaxed text-[#514A45]">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-[#681822]" aria-hidden="true" />
                {ur ? 'خالی جگہیں خود شامل ہو جائیں گی۔ اپنا نمبر نجی رکھیں۔' : 'Spaces are added automatically. Keep your number private.'}
              </p>
            </div>
            {notice && <p role="status" className="rounded-xl border border-[#E8D3B4] bg-[#FFF8EA] p-4 text-sm font-medium text-[#6B420B]">{notice}</p>}
            {error && <CitizenNotice>{error}</CitizenNotice>}
            <Button type="submit" variant="primary" size="md" className="w-full min-h-[58px] text-base font-extrabold" isLoading={loading} leftIcon={<Search className="size-5" />}>
              {ur ? 'شکایت کی صورتحال دیکھیں' : 'Check Complaint Status'}
            </Button>
          </form>
        ) : (
          <section aria-live="polite" className="animate-in fade-in duration-300">
            <div className="rounded-[22px] border-2 border-[#E1D4D2] bg-[#FAF6F5] p-5 sm:p-7">
              <p className="mb-3 flex items-center gap-2 text-sm font-extrabold text-[#681822]"><CheckCircle2 className="size-5" />{ur ? 'تصدیق شدہ تازہ صورتحال' : 'Current complaint status'}</p>
              <h2 className="text-[clamp(1.65rem,5vw,2.4rem)] font-black leading-tight text-[#1B1717]">{copy.title}</h2>
              <p className="mt-3 max-w-prose text-base font-medium leading-relaxed text-[#393230]">{copy.explanation}</p>
              <div className="mt-6 rounded-xl border border-[#E4DEDA] bg-white p-4">
                <p className="flex items-center gap-2 text-sm font-extrabold text-[#681822]"><Clock3 className="size-4" />{ur ? 'اگلا مرحلہ' : 'What happens next?'}</p>
                <p className="mt-1 text-sm leading-relaxed text-[#4F4845]">{copy.next}</p>
              </div>
            </div>
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {record.submitted_at && <div className="rounded-xl border border-[#EAE4DF] p-4"><p className="text-xs font-bold text-[#605751]">{ur ? 'جمع کرانے کی تاریخ' : 'Submitted'}</p><p className="mt-1 text-base font-extrabold text-[#211C1C]">{formatDate(record.submitted_at)}</p></div>}
              {record.updated_at && <div className="rounded-xl border border-[#EAE4DF] p-4"><p className="text-xs font-bold text-[#605751]">{ur ? 'آخری اپ ڈیٹ' : 'Last updated'}</p><p className="mt-1 text-base font-extrabold text-[#211C1C]">{formatDate(record.updated_at)}</p></div>}
            </div>
            {departments.length > 0 && (
              <div className="mt-5 rounded-xl border border-[#EAE4DF] p-5">
                <h3 className="text-sm font-extrabold text-[#681822]">{ur ? 'تصدیق شدہ متعلقہ محکمے' : 'Assigned department' + (departments.length > 1 ? 's' : '')}</h3>
                <ul className="mt-2 space-y-2">{departments.map((name) => <li key={name} className="text-base font-bold text-[#262020]">{name}</li>)}</ul>
              </div>
            )}
            {record.public_work?.map((work,index) => {
              const remaining = Date.parse(work.deadline)-now;
              const active = ['assigned','in_progress','returned'].includes(work.status);
              const department = record.public_issues?.find(issue=>issue.department_id===work.department)?.department_name || work.department.toUpperCase();
              return <article key={work.department+'-'+index} className="mt-5 rounded-xl border border-[#EAE4DF] p-4 space-y-2">
                <h3 className="font-bold">{department}</h3>
                <p className="text-sm">{work.status==='pending_review'?(ur?'محکمانہ تصدیق کا انتظار':'Completion awaiting department verification'):work.status==='verified'?(ur?'کام کی تصدیق ہو گئی':'Work verified'):work.status==='rejected'?(ur?'محکمانہ کارروائی بند':'Department task closed'):(ur?'فیلڈ افسر کو تفویض':'Assigned to field officer')}</p>
                {Number.isFinite(Date.parse(work.deadline))&&<p className="text-sm">{ur?'آخری تاریخ':'Deadline'}: {new Date(work.deadline).toLocaleString(ur?'ur-PK':'en-PK',{timeZone:'Asia/Karachi',dateStyle:'medium',timeStyle:'short'})}</p>}
                {active&&Number.isFinite(remaining)&&<p className="font-bold">{remaining<0?(ur?'تاخیر':'Overdue'):(ur?'باقی وقت':'Time remaining')}: {Math.floor(Math.abs(remaining)/3600000)}h {Math.floor(Math.abs(remaining)%3600000/60000)}m</p>}
                {active&&remaining<=-48*3600000&&<Link to="/dashboard" className="text-sm font-bold text-[#681822]">{ur?'افسر کی رپورٹ کے لیے اکاؤنٹ کھولیں':'Sign in to report the overdue officer'}</Link>}
              </article>;
            })}
            {record.public_updates && record.public_updates.length > 0 && (
              <details className="group mt-5 rounded-xl border border-[#EAE4DF] p-5">
                <summary className="cursor-pointer text-sm font-extrabold text-[#681822]">{ur ? 'محکمے کی اصل اپ ڈیٹس دیکھیں' : 'View official updates'} ({record.public_updates.length})</summary>
                <ul className="mt-4 space-y-3">{record.public_updates.map((update, index) => <li key={`${update.at}-${index}`} className="rounded-lg bg-[#FAF8F6] p-3 text-sm text-[#282323]"><p className="font-semibold">{update.message}</p><time className="mt-1 block text-xs text-[#635B55]">{formatDate(update.at)}</time></li>)}</ul>
              </details>
            )}
            <div className="mt-5 rounded-xl border border-[#EAE4DF] p-5">
              <h3 className="text-sm font-extrabold text-[#681822]">{ur ? 'اپنی اصل شکایت دیکھیں' : 'View your original complaint'}</h3>
              <p className="mt-2 text-sm leading-relaxed">{ur ? 'اپنا نجی ٹریکنگ نمبر محفوظ رکھیں۔ اکاؤنٹ بنانے کی ضرورت نہیں۔' : 'Your private tracking number provides access to your submitted statement. No account is required.'}</p>
              {narrative === null ? <button type="button" disabled={narrativeBusy} onClick={() => void openNarrative()} className="mt-4 min-h-11 rounded-xl bg-[#681822] px-4 text-sm font-bold text-white disabled:opacity-60">{narrativeBusy ? (ur ? 'لوڈ ہو رہا ہے' : 'Loading…') : (ur ? 'شکایت کھولیں' : 'Open complaint')}</button> : <>
                <p className="mt-4 whitespace-pre-wrap break-words rounded-xl bg-[#FAF8F6] p-4 text-sm leading-relaxed text-[#282323]">{narrative}</p>
                <button type="button" onClick={resetNarrative} className="mt-3 min-h-11 text-sm font-bold text-[#681822]">{ur ? 'شکایت چھپائیں' : 'Hide complaint'}</button>
              </>}
              {narrativeError && <p role="alert" className="mt-3 text-sm text-[#681822]">{narrativeError}</p>}
            </div>
            <button type="button" onClick={() => { resetResult(); setTrackingNumber(''); setError(''); }} className="mt-7 inline-flex min-h-11 items-center gap-2 text-sm font-extrabold text-[#681822] hover:underline">
              <RotateCcw className="size-4" />{ur ? 'دوسری شکایت ٹریک کریں' : 'Track another complaint'}
            </button>
          </section>
        )}

        <div className="mt-8 flex flex-col gap-3 border-t border-[#EBE7E3] pt-5 text-sm font-bold sm:flex-row sm:items-center sm:justify-between">
          <Link to="/submit" className="inline-flex min-h-11 items-center gap-2 text-[#681822] hover:underline">{ur ? 'نئی شکایت درج کریں' : 'Submit a new complaint'}<ArrowRight className="size-4" /></Link>
          <Link to="/faq" className="inline-flex min-h-11 items-center text-[#413B38] hover:underline">{ur ? 'سوالات اور مدد' : 'Need help? Read FAQs'}</Link>
        </div>
      </div>
    </main>
  );
};

export default ComplaintTracker;
