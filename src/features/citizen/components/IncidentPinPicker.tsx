import { useState, useRef, useEffect, type ReactNode } from 'react';
import { MapPin, CheckCircle2, AlertTriangle, RotateCcw } from 'lucide-react';
import { verifyIncidentLocation } from '../../../lib/geo/sindhEligibility';
import { useLanguage } from '../../../context/LanguageContext';

export type IncidentPin = { latitude: number; longitude: number };

export interface IncidentPinPickerProps {
  value: IncidentPin | null;
  onChange: (point: IncidentPin | null, identifyArea?: boolean) => void;
  allowAreaLookup?: boolean;
  locationFields?: ReactNode;
  onEditLocationDetails?: () => void;
  onLocatingChange?: (isLocating: boolean) => void;
  error?: string;
}

/**
 * Mandatory Live Incident Location Section.
 * - Single clean action: "Add location"
 * - In-progress: "Getting your location..." with subtle spinner
 * - Attached: "Location attached." with maroon/neutral checkmark, "Update location" & "Clear"
 * - Zero maps, zero manual coordinates inputs, zero lat/lon display, zero centroid fallback.
 */
export function IncidentPinPicker({
  value,
  onChange,
  onLocatingChange,
  allowAreaLookup = false,
  locationFields,
  onEditLocationDetails,
  error,
}: IncidentPinPickerProps) {
  const { language } = useLanguage();
  const ur = language === 'ur';

  const [isLocating, setIsLocating] = useState(false);
  const [confirmLocation, setConfirmLocation] = useState(false);
  const [outsideServiceAreaOpen, setOutsideServiceAreaOpen] = useState(false);
  const confirmationRef = useRef<HTMLDialogElement>(null);
  const outsideServiceAreaRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!confirmLocation) return;
    const dialog = confirmationRef.current;
    if (dialog) {
      try {
        if (typeof dialog.showModal === 'function') dialog.showModal();
        else dialog.setAttribute('open', '');
      } catch {
        dialog.setAttribute('open', '');
      }
    }
    return () => {
      if (dialog?.open && typeof dialog.close === 'function') {
        try { dialog.close(); } catch { dialog.removeAttribute('open'); }
      }
    };
  }, [confirmLocation]);
  useEffect(() => {
    if (!outsideServiceAreaOpen) return;
    const dialog = outsideServiceAreaRef.current;
    if (dialog) {
      try {
        if (typeof dialog.showModal === 'function') dialog.showModal();
        else dialog.setAttribute('open', '');
      } catch {
        dialog.setAttribute('open', '');
      }
    }
    return () => {
      if (dialog?.open && typeof dialog.close === 'function') dialog.close();
      else dialog?.removeAttribute('open');
    };
  }, [outsideServiceAreaOpen]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleLocate = (identifyArea = false) => {
    setErrorMessage(null);

    if (typeof window === 'undefined' || !navigator.geolocation) {
      setErrorMessage(
        ur
          ? 'مقام حاصل نہیں ہو سکا۔ براہِ کرم دوبارہ کوشش کریں۔'
          : 'Unable to get your location. Please try again.'
      );
      return;
    }

    setIsLocating(true);
    onLocatingChange?.(true);

    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setIsLocating(false);
        onLocatingChange?.(false);

        const lat = coords.latitude;
        const lon = coords.longitude;
        const check = verifyIncidentLocation(lat, lon);

        if (!check.eligible) {
          onChange(null);
          if (check.code === 'OUTSIDE_SINDH') {
            setErrorMessage(null);
            setOutsideServiceAreaOpen(true);
          } else {
            setErrorMessage(ur ? check.messageUrdu : check.message);
          }
          return;
        }

        setErrorMessage(null);
        onChange({ latitude: lat, longitude: lon }, identifyArea);
      },
      (geoError) => {
        setIsLocating(false);
        onLocatingChange?.(false);
        onChange(null);

        if (geoError.code === 1) {
          // GeolocationPositionError.PERMISSION_DENIED
          setErrorMessage(
            ur
              ? 'جاری رکھنے کے لیے مقام کی اجازت دیں۔'
              : 'Allow location access to continue.'
          );
        } else {
          setErrorMessage(
            ur
              ? 'مقام حاصل نہیں ہو سکا۔ براہِ کرم دوبارہ کوشش کریں۔'
              : 'Unable to get your location. Please try again.'
          );
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handleClear = () => {
    onChange(null);
    setErrorMessage(null);
  };

  const isAttached = Boolean(value && !errorMessage);

  return (
    <div
      id="incidentLocation"
      data-testid="incident-pin-picker"
      className="rounded-2xl border border-[#E0DCD6] bg-[#FAF9F7] p-4 sm:p-5 space-y-3.5 text-start"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#F7EFF0] text-[#681822] flex items-center justify-center shrink-0">
            <MapPin className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs sm:text-[13px] font-bold text-[#141414]">
              {ur ? 'مسئلے کا مقام' : 'Issue location'}
            </h3>
            <p className="text-[11px] text-[#77716E]">
              {ur
                ? 'مسئلے کی جگہ پر موجود ہوتے ہوئے اپنا مقام منسلک کریں۔'
                : 'Attach your location while at the issue site.'}
            </p>
          </div>
        </div>

        {/* Status Confirmation Badge */}
        {isAttached && (
          <span
            data-testid="location-attached-badge"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#681822] bg-[#F7EFF0] border border-[#ECD9DC] px-2.5 py-1 rounded-full"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-[#681822]" />
            {ur ? 'مقام منسلک ہو گیا۔' : 'Location attached.'}
          </span>
        )}
      </div>

      {/* Main Action Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
        <button
          type="button"
          ref={triggerRef}
          onClick={() => { onEditLocationDetails?.(); setConfirmLocation(true); }}
          disabled={isLocating}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-[#F2EFEA] border border-[#D9D3CC] text-[#141414] font-ui font-semibold text-xs transition shadow-2xs active:scale-[0.99] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isLocating ? (
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#681822] border-t-transparent motion-reduce:animate-none" />
          ) : (
            <MapPin className="w-3.5 h-3.5 text-[#681822]" />
          )}
          <span>
            {isLocating
              ? ur
                ? 'آپ کا مقام حاصل کیا جا رہا ہے…'
                : 'Getting your location...'
              : isAttached
                ? ur
                  ? 'مقام تبدیل کریں'
                  : 'Update location'
                : ur
                  ? 'مقام شامل کریں'
                  : 'Add location'}
          </span>
        </button>

        {isAttached && (
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-[#77716E] hover:text-[#681822] hover:bg-[#F7EFF0] transition cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>{ur ? 'مقام ہٹائیں' : 'Clear'}</span>
          </button>
        )}
      </div>

      {confirmLocation && (
        <dialog
          ref={confirmationRef}
          aria-labelledby="incident-confirm-heading"
          aria-describedby="incident-confirm-description"
          onCancel={(event) => { event.preventDefault(); setConfirmLocation(false); triggerRef.current?.focus(); }}
          className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-[#D9D3CC] bg-white p-6 text-[#141414] shadow-xl backdrop:bg-black/60"
          dir={ur ? 'rtl' : 'ltr'}
        >
          <h2 id="incident-confirm-heading" className="text-lg font-bold">{ur ? 'مسئلے کا درست مقام شامل کریں' : 'Add the exact complaint location'}</h2>
          <p id="incident-confirm-description" className="mt-3 text-sm leading-relaxed">{ur ? 'مقام شامل کرنے سے پہلے یقینی بنائیں کہ آپ مسئلے کی اصل جگہ پر موجود ہیں، اپنے گھر کا مقام شامل نہ کریں اگر مسئلہ کسی اور جگہ ہے۔' : 'Please make sure you are at the exact site of the reported issue. Do not share your home location unless the issue is there.'}</p>
          {locationFields && <div className="mt-5 space-y-4">{locationFields}</div>}
          {allowAreaLookup && <p className="mt-3 text-xs leading-relaxed text-[#625D58]">{ur ? 'علاقہ خودکار معلوم کرنے کے لیے تازہ GPS مقام اور انٹرنیٹ IP جیوکوڈنگ فراہم کنندہ BigDataCloud کو ملیں گے۔ آپ صرف GPS کا انتخاب بھی کر سکتے ہیں۔' : 'Automatic area identification shares your current GPS coordinates and internet IP with the geocoding provider BigDataCloud. You can also choose GPS only.'}</p>}
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <button type="button" className="rounded-xl border px-4 py-3 text-sm font-semibold" onClick={() => { setConfirmLocation(false); triggerRef.current?.focus(); }}>{ur ? 'منسوخ کریں' : 'Cancel'}</button>
            <button type="button" className="rounded-xl bg-[#681822] px-4 py-3 text-sm font-bold text-white" onClick={() => { setConfirmLocation(false); handleLocate(false); }}>{ur ? 'مقام کی تصدیق کریں' : 'Confirm and add location'}</button>
            {allowAreaLookup && <button type="button" className="rounded-xl bg-[#681822] px-4 py-3 text-sm font-bold text-white" onClick={() => { setConfirmLocation(false); handleLocate(true); }}>{ur ? 'مقام شامل کریں اور علاقہ معلوم کریں' : 'Add location and identify area'}</button>}
          </div>
        </dialog>
      )}

      {outsideServiceAreaOpen && (
        <dialog
          ref={outsideServiceAreaRef}
          data-testid="outside-sindh-dialog"
          aria-labelledby="outside-sindh-heading"
          onCancel={(event) => {
            event.preventDefault();
            setOutsideServiceAreaOpen(false);
            triggerRef.current?.focus();
          }}
          className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-[#E8C9CD] bg-white p-6 text-[#141414] shadow-2xl backdrop:bg-black/65"
          dir={ur ? 'rtl' : 'ltr'}
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FCEBEC] text-[#9B1C2C]">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <h2 id="outside-sindh-heading" className="mt-4 text-lg font-bold text-[#681822]">
            {ur ? 'سروس کے دائرہ کار سے باہر' : 'Outside our service area'}
          </h2>
          <p data-testid="location-error-alert" role="alert" className="mt-3 text-sm leading-relaxed text-[#393330]">
            {ur
              ? 'آوازِ عوام فی الحال صرف سندھ، پاکستان کے اندر واقع مقامات کی شکایات قبول کرتا ہے۔ آپ کا موجودہ GPS مقام سندھ سے باہر معلوم ہوتا ہے، اس لیے آپ یہ شکایت جمع نہیں کرا سکتے۔'
              : 'Awaaz-e-Awam currently accepts complaints only for locations within Sindh, Pakistan. Your current GPS location appears to be outside Sindh, so you cannot continue with this submission.'}
          </p>
          <p className="mt-2 text-xs leading-relaxed text-[#77716E]">
            {ur
              ? 'اگر آپ سندھ میں موجود ہیں تو اپنے آلے کی Location Permission چیک کریں اور دوبارہ کوشش کریں۔'
              : 'If you are in Sindh, check your device location permission and try again.'}
          </p>
          <div className="mt-6 flex justify-end">
            <button
              type="button"
              autoFocus
              className="rounded-xl bg-[#681822] px-5 py-3 text-sm font-bold text-white hover:bg-[#53131B]"
              onClick={() => {
                setOutsideServiceAreaOpen(false);
                triggerRef.current?.focus();
              }}
            >
              {ur ? 'سمجھ گیا' : 'Understood'}
            </button>
          </div>
        </dialog>
      )}

      {/* Dynamic Error / Permission / Boundary Alert */}
      {errorMessage && (
        <div
          role="alert"
          data-testid="outside-sindh-alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-900"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Step Form-Level Error */}
      {error && !errorMessage && (
        <p role="alert" className="text-xs font-semibold text-[#B4233E]">
          {error}
        </p>
      )}
    </div>
  );
}
