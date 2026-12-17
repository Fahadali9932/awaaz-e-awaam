import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type {
  Complaint,
  ComplaintStatus,
  ComplaintSubmissionInput,
  DepartmentComplaintView,
  DepartmentId,
  ComplaintTimelineEvent,
  CitizenOverviewStats,
  SubmissionResult,
} from '../types';
import type { IComplaintService } from './IComplaintService';
import { complaintService as mockComplaintService } from './MockComplaintService';
import { verifyIncidentLocation } from '../lib/geo/sindhEligibility';

const fallback = mockComplaintService;

const formatTimelineEvents = (rows: any[] = []): ComplaintTimelineEvent[] =>
  rows
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((r) => ({
      id: r.id,
      status: r.status,
      title: r.title,
      titleUrdu: r.title_urdu,
      description: r.description,
      descriptionUrdu: r.description_urdu,
      timestamp: r.created_at,
      actorRole:
        r.actor_role === 'department_staff'
          ? 'department_officer'
          : r.actor_role === 'main_admin'
          ? 'administrator'
          : r.actor_role,
    }));

const mapComplaintRow = (r: any): Complaint => {
  const routingMeta = r.redaction_flags?.multi_department_routing;
  return {
    id: r.id,
    citizenId: r.citizen_id,
    citizenName: '',
    referenceNumber: r.reference_number,
    district: r.incident_district,
    locality: r.incident_locality,
    publicLocation: r.incident_public_location,
    title: r.generated_heading ?? r.title ?? 'Public complaint',
    description: r.sanitized_description ?? r.description,
    sanitizedDescription: r.sanitized_description ?? r.description,
    generatedHeading: r.generated_heading ?? r.title ?? 'Public complaint',
    factualSummary: r.factual_summary ?? r.description,
    redactionFlags: r.redaction_flags ?? undefined,
    redactionNeedsReview: r.redaction_needs_review ?? false,
    detectedLanguage: r.detected_language,
    status: r.status,
    assignedDepartmentId: r.assigned_department_id,
    assignedDepartmentIds: r.assigned_department_ids?.length ? r.assigned_department_ids : (r.assigned_department_id ? [r.assigned_department_id] : []),
    predictedDepartmentId: r.predicted_department_id,
    predictedDepartmentIds: routingMeta?.departments || (r.predicted_department_id ? [r.predicted_department_id] : []),
    predictionConfidence: r.prediction_confidence == null ? undefined : Number(r.prediction_confidence),
    isMultiLabel: routingMeta?.is_multilabel ?? false,
    hasHazard: routingMeta?.has_hazard ?? false,
    issues: routingMeta?.issues,
    submittedAt: r.created_at,
    updatedAt: r.updated_at,
    timeline: formatTimelineEvents(r.complaint_timeline_events),
    isDemonstration: r.is_demonstration,
    manualPriority: r.manual_priority ?? undefined,
    manualPriorityReason: r.manual_priority_reason ?? undefined,
    manualPriorityBy: r.manual_priority_by ?? undefined,
    manualPriorityAt: r.manual_priority_at ?? undefined,
  };
};

// This is a browser-side, authenticated query. Never fetch the credential
// digests (claim_code_hash and guest_tracking_hash) stored on complaints:
// possessing a guest claim digest is sufficient to claim that case via RPC.
const COMPLAINT_SELECT_QUERY = 'id,citizen_id,reference_number,incident_district,incident_locality,incident_public_location,title,description,sanitized_description,generated_heading,factual_summary,redaction_flags,redaction_needs_review,detected_language,status,assigned_department_id,assigned_department_ids,predicted_department_id,prediction_confidence,is_multilabel,has_hazard,created_at,updated_at,is_demonstration,manual_priority,manual_priority_reason,manual_priority_by,manual_priority_at,complaint_timeline_events(*)';

export class ComplaintSubmissionError extends Error {
  constructor(
    message: string,
    public readonly code:
      | 'RATE_LIMITED'
      | 'AUTHENTICATION_REQUIRED'
      | 'CITIZEN_ACCOUNT_REQUIRED'
      | 'VALIDATION_FAILED'
      | 'SUBMISSION_UNAVAILABLE'
      | 'LOCATION_REQUIRED'
      | 'INVALID_COORDINATES'
      | 'OUTSIDE_SINDH'
      | 'UNSUPPORTED_SERVICE_AREA'
      | 'LOCATION_VERIFICATION_UNAVAILABLE'
  ) {
    super(message);
    this.name = 'ComplaintSubmissionError';
  }
}

type FunctionErrorPayload = { error?: unknown; code?: unknown };

const safeSubmissionError = async (cause: unknown): Promise<ComplaintSubmissionError> => {
  const response = (cause as { context?: unknown } | null)?.context as
    | { status?: unknown; clone?: () => { json: () => Promise<unknown> } }
    | undefined;
  const status = typeof response?.status === 'number' ? response.status : undefined;
  let payload: FunctionErrorPayload | undefined;

  try {
    const body = await response?.clone?.().json();
    if (body && typeof body === 'object') payload = body as FunctionErrorPayload;
  } catch {
    // A gateway response can be empty or non-JSON. The status remains enough
    // to provide a safe action without exposing transport or database details.
  }

  if (status === 429 || payload?.code === 'RATE_LIMITED') {
    return new ComplaintSubmissionError('Too many complaint submissions. Please wait before trying again.', 'RATE_LIMITED');
  }
  if (status === 401) {
    return new ComplaintSubmissionError(
      'Unable to connect to submission service. Please ensure the latest Edge Function is deployed in Supabase.',
      'SUBMISSION_UNAVAILABLE'
    );
  }
  if (status === 403 || payload?.code === 'CITIZEN_ACCOUNT_REQUIRED') {
    return new ComplaintSubmissionError(
      'Please use a citizen account to submit a complaint.',
      'CITIZEN_ACCOUNT_REQUIRED'
    );
  }
  if (status === 400 || payload?.code === 'INVALID_COMPLAINT_PAYLOAD') {
    return new ComplaintSubmissionError(
      'Please review the complaint details and try again. Your entered details have not been cleared.',
      'VALIDATION_FAILED'
    );
  }
  return new ComplaintSubmissionError(
    'We could not submit the complaint right now. Your entered details are still here; please try again shortly.',
    'SUBMISSION_UNAVAILABLE'
  );
};

export class SupabaseComplaintService implements IComplaintService {
  async getComplaints(): Promise<Complaint[]> {
    return this.getCitizenComplaints();
  }

  async getCitizenComplaints(citizenId?: string): Promise<Complaint[]> {
    if (!isSupabaseConfigured() || !supabase) return fallback.getCitizenComplaints(citizenId);
    try {
      let query: any = supabase
        .from('complaints')
        .select(COMPLAINT_SELECT_QUERY);
      if (citizenId) {
        query = query.eq('citizen_id', citizenId);
      }
      const { data, error } = await query.order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []).map(mapComplaintRow);
    } catch {
      throw new Error('Your complaint records could not be loaded from the live service. Please refresh and try again.');
    }
  }

  async getComplaintByReference(referenceNumber: string): Promise<Complaint | null> {
    if (!isSupabaseConfigured() || !supabase) return fallback.getComplaintByReference(referenceNumber);
    const cleaned = referenceNumber.trim();
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cleaned);

    let queryBuilder = supabase.from('complaints').select(COMPLAINT_SELECT_QUERY);
    if (isUuid) {
      queryBuilder = queryBuilder.or(`reference_number.eq.${cleaned.toUpperCase()},id.eq.${cleaned}`);
    } else {
      queryBuilder = queryBuilder.eq('reference_number', cleaned.toUpperCase());
    }

    const { data, error } = await queryBuilder.maybeSingle();
    if (error) throw error;
    return data ? mapComplaintRow(data) : null;
  }

  async submitComplaint(input: ComplaintSubmissionInput): Promise<SubmissionResult> {
    if (!isSupabaseConfigured() || !supabase) return fallback.submitComplaint(input);

    const geoCheck = verifyIncidentLocation(input.incidentLatitude, input.incidentLongitude);
    if (!geoCheck.eligible) {
      const geoCode = geoCheck.code === 'ELIGIBLE_SINDH' || geoCheck.code === 'ELIGIBLE_EXTERNAL' ? 'VALIDATION_FAILED' : geoCheck.code;
      throw new ComplaintSubmissionError(geoCheck.message, geoCode);
    }

    const payload = {
        title: input.title,
        description: input.description,
        incidentDistrict: input.district,
        incidentLocality: input.locality,
        incidentPublicLocation: input.publicLocation,
        incidentLatitude: input.incidentLatitude,
        incidentLongitude: input.incidentLongitude,
        citizenName: input.citizenName,
        citizenPhone: input.citizenPhone,
        citizenEmail: input.citizenEmail,
        residentialAddress: input.residentialAddress,
        isDemonstration: false,
        clarificationAnswer: input.clarificationAnswer,
      };
    const photo = input.photo;
    if (!(photo instanceof Blob) || photo.size === 0 || photo.size > 1024 * 1024 ||
        !['image/jpeg', 'image/png', 'image/webp'].includes(photo.type)) {
      throw new ComplaintSubmissionError('Attach an actual incident photograph (JPEG, PNG or WebP, up to 1 MB).', 'VALIDATION_FAILED');
    }
    const extension = photo.type === 'image/png' ? 'png' : photo.type === 'image/webp' ? 'webp' : 'jpg';
    const form = new FormData();
    form.append('payload', JSON.stringify(payload));
    form.append('photo', photo, 'incident.' + extension);
    const { data, error } = await supabase.functions.invoke('submit-classified-complaint', { body: form, headers:{'X-Awaaz-Expected-Citizen':input.expectedCitizenId??'guest'} });
    if (error) {
      const subError = await safeSubmissionError(error);
      throw subError;
    }
    if (data?.error) {
      const serverCode = typeof data.code === 'string' ? data.code : 'SUBMISSION_UNAVAILABLE';
      const geoCodes = [
        'LOCATION_REQUIRED',
        'INVALID_COORDINATES',
        'OUTSIDE_SINDH',
        'UNSUPPORTED_SERVICE_AREA',
        'LOCATION_VERIFICATION_UNAVAILABLE',
      ] as const;
      const isGeoCode = (geoCodes as readonly string[]).includes(serverCode);
      const typedCode = isGeoCode
        ? (serverCode as (typeof geoCodes)[number])
        : 'SUBMISSION_UNAVAILABLE';
      throw new ComplaintSubmissionError(
        isGeoCode
          ? String(data.error)
          : 'We could not submit the complaint right now. Your entered details are still here; please try again shortly.',
        typedCode
      );
    }
    // Only the database's persisted assignment is authoritative. A classifier
    // candidate is never an assigned department, especially on held cases.
    const routedDepts = Array.isArray(data.assigned_department_ids)
      ? data.assigned_department_ids
      : (data.assigned_department_id ? [data.assigned_department_id] : []);

    return {
      complaintId: data.complaint_id,
      incidentLocationSaved: data.incident_location_saved,
      referenceNumber: data.reference_number,
      isSimulated: false,
      timestamp: new Date().toISOString(),
      message: data.needs_review
        ? 'Your complaint was received and is awaiting safe routing review.'
        : 'Your complaint was securely routed to the responsible department.',
      departmentId: data.assigned_department_id || routedDepts[0] || undefined,
      departments: routedDepts,
      status: data.status,
      needsReview: Boolean(data.needs_review),
      claimCode: data.claim_code,
      guestTrackingNumber: data.guest_tracking_number,
    };
  }

  async trackGuestComplaint(trackingNumber: string): Promise<{
    found: boolean;
    public_status?: string;
    display_status?: string;
    public_category?: string;
    submitted_at?: string;
    updated_at?: string;
    public_updates?: Array<{ status: string; at: string; message: string }>;
    is_multilabel?: boolean;
    public_work?: Array<{ department: string; assignedAt: string; deadline: string; status: string; serverNow: string }>;
    public_issues?: Array<{
      department_name: string;
      department_id: string;
      status: string;
      display_status: string;
    }>;
    error?: string;
  }> {
    if (!isSupabaseConfigured() || !supabase) {
      return fallback.trackGuestComplaint(trackingNumber);
    }

    const normalized = trackingNumber.replace(/\s+/g, '');
    if (!/^\d{24}$/.test(normalized)) {
      return {
        found: false,
        error: "We couldn't find a complaint with that number. Check it and try again.",
      };
    }

    try {
      const hashBuffer = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(normalized)
      );
      const trackingHash = Array.from(new Uint8Array(hashBuffer))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');

      const { data, error } = await supabase.rpc('get_guest_complaint_status', {
        p_tracking_hash: trackingHash,
      });

      if (error) throw error;

      if (data?.rate_limited === true) return { found: false, error: 'Too many tracking requests. Please try again shortly.' };
      if (!data || data.found !== true) {
        return {
          found: false,
          error: "We couldn't find a complaint with that number. Check it and try again.",
        };
      }

      return {
        found: true,
        public_status: data.public_status,
        display_status: data.display_status,
        public_category: data.public_category,
        submitted_at: data.submitted_at,
        updated_at: data.updated_at,
        public_updates: data.public_updates,
        is_multilabel: data.is_multilabel,
        public_issues: data.public_issues,
        public_work: data.public_work,
      };
    } catch {
      throw new Error('Tracking service unavailable. Please try again.');
    }
  }

  async claimComplaint(
    referenceNumber: string,
    claimCode: string
  ): Promise<{ success: boolean; complaintId?: string; referenceNumber?: string; error?: string }> {
    if (!isSupabaseConfigured() || !supabase) {
      return fallback.claimComplaint(referenceNumber, claimCode);
    }

    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session?.user) {
      return {
        success: false,
        error: 'Please sign in or create a citizen account before claiming a complaint.',
      };
    }

    const cleanRef = referenceNumber.trim().toUpperCase();
    const cleanCode = claimCode.trim().toUpperCase();

    // Compute SHA-256 hash using Web Crypto API if available
    let claimCodeHash = cleanCode;
    try {
      if (typeof crypto !== 'undefined' && crypto.subtle) {
        const msgUint8 = new TextEncoder().encode(cleanCode);
        const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        claimCodeHash = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
      }
    } catch {
      claimCodeHash = cleanCode;
    }

    const { data, error } = await supabase.rpc('claim_guest_complaint', {
      p_reference_number: cleanRef,
      p_claim_code_hash: claimCodeHash,
    });

    if (error) {
      return {
        success: false,
        error: error.message || 'Invalid reference number or claim code. Please check and try again.',
      };
    }

    return {
      success: true,
      complaintId: data?.complaint_id,
      referenceNumber: data?.reference_number,
    };
  }

  async getOverviewStats(): Promise<CitizenOverviewStats> {
    const rows = await this.getCitizenComplaints();
    return {
      totalComplaints: rows.length,
      pendingComplaints: rows.filter((x) => x.status === 'submitted' || x.status === 'under_review').length,
      inProgressComplaints: rows.filter((x) => x.status === 'assigned' || x.status === 'in_progress').length,
      resolvedComplaints: rows.filter((x) => x.status === 'resolved').length,
    };
  }

  async getDepartmentComplaints(departmentId: DepartmentId): Promise<DepartmentComplaintView[]> {
    if (!isSupabaseConfigured() || !supabase) return fallback.getDepartmentComplaints(departmentId);
    try {
      const { data, error } = await supabase
        .from('complaints')
        .select(COMPLAINT_SELECT_QUERY)
        .or(`assigned_department_id.eq.${departmentId},assigned_department_ids.cs.{${departmentId}}`)
        .order('created_at', { ascending: false });
      if (error) throw error;
      const remote = ((data ?? []).map(mapComplaintRow) as DepartmentComplaintView[]);
      return remote;
    } catch {
      throw new Error('Assigned complaints could not be loaded from the live service. Please refresh and try again.');
    }
  }

  async getReviewQueueComplaints(): Promise<DepartmentComplaintView[]> {
    if (!isSupabaseConfigured() || !supabase) return fallback.getReviewQueueComplaints();
    try {
      const { data: session, error: sessionError } = await supabase.auth.getUser();
      if (sessionError || !session.user) return [];
      const { data: isAdmin, error: roleError } = await supabase.rpc('is_main_admin', {
        p_user_id: session.user.id,
      });
      if (roleError) throw roleError;
      if (isAdmin !== true) return [];
      const { data, error } = await supabase
        .from('complaints')
        .select(COMPLAINT_SELECT_QUERY)
        .eq('status', 'under_review')
        .order('created_at', { ascending: false });
      if (error) throw error;
      const remote = ((data ?? []).map(mapComplaintRow) as DepartmentComplaintView[]);
      return remote;
    } catch {
      throw new Error('Review queue complaints could not be loaded from the live service. Please refresh and try again.');
    }
  }

  async getDepartmentComplaintByReference(
    departmentId: DepartmentId,
    referenceNumber: string
  ): Promise<DepartmentComplaintView | null> {
    if (!isSupabaseConfigured() || !supabase) {
      return fallback.getDepartmentComplaintByReference(departmentId, referenceNumber);
    }
    const cleaned = referenceNumber.trim();
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cleaned);

    let queryBuilder = supabase
      .from('complaints')
      .select(COMPLAINT_SELECT_QUERY);

    if (isUuid) {
      queryBuilder = queryBuilder.or(`reference_number.eq.${cleaned.toUpperCase()},id.eq.${cleaned}`);
    } else {
      queryBuilder = queryBuilder.eq('reference_number', cleaned.toUpperCase());
    }

    const { data, error } = await queryBuilder.maybeSingle();
    if (error) throw error;
    if (!data) return null;
    if (data.assigned_department_id !== departmentId && !data.assigned_department_ids?.includes(departmentId)) {
      return null;
    }
    return mapComplaintRow(data) as DepartmentComplaintView;
  }

  async updateComplaintStatus(
    departmentId: DepartmentId,
    referenceNumber: string,
    newStatus: ComplaintStatus,
    note = '',
    noteUrdu = ''
  ): Promise<{ success: boolean; complaint: DepartmentComplaintView }> {
    if (!isSupabaseConfigured() || !supabase) {
      return fallback.updateComplaintStatus(departmentId, referenceNumber, newStatus, note, noteUrdu);
    }

    const item = await this.getDepartmentComplaintByReference(departmentId, referenceNumber);
    if (!item) {
      throw new Error(`Complaint ${referenceNumber} is not assigned to your department.`);
    }

    const statusTitles: Record<ComplaintStatus, { en: string; ur: string }> = {
      submitted: { en: 'Complaint Reopened', ur: 'شکایت دوبارہ کھولی گئی' },
      under_review: { en: 'Under Departmental Review', ur: 'محکمانہ جائزہ شروع' },
      assigned: { en: 'Pending Department Acceptance', ur: 'محکمانہ توثیق کے منتظر' },
      accepted: { en: 'Complaint Accepted by Department', ur: 'محکمے کی جانب سے شکایت منظور کر لی گئی' },
      in_progress: { en: 'Remediation In Progress', ur: 'ازالے کی کارروائی جاری' },
      partly_resolved: { en: 'Partially Resolved', ur: 'جزوی طور پر حل شدہ' },
      resolved: { en: 'Remediation Verified & Resolved', ur: 'مسئلہ حل کر دیا گیا ہے' },
      rejected: { en: 'Complaint Closed / Not Actionable', ur: 'شکایت بند کر دی گئی' },
    };

    const titleInfo = statusTitles[newStatus] || {
      en: `Status updated to ${newStatus.replace('_', ' ')}`,
      ur: 'شکایت کی پیش رفت تبدیل ہو گئی',
    };

    const titleEn = titleInfo.en;
    const titleUr = titleInfo.ur;
    const noteEn = note.trim() || `Status changed to ${newStatus.replace('_', ' ')}.`;
    const noteUr =
      noteUrdu.trim() ||
      (newStatus === 'resolved'
        ? 'فیلڈ تصدیق کے بعد شکایت حل کر دی گئی ہے۔'
        : 'محکمہ کی جانب سے کارروائی کی تفصیلات درج کی گئیں۔');

    const { error } = await supabase.rpc('staff_update_complaint_status', {
      p_complaint_id: item.id,
      p_new_status: newStatus,
      p_title_en: titleEn,
      p_title_ur: titleUr,
      p_note_en: noteEn,
      p_note_ur: noteUr,
    });

    if (error) {
      if (error.message?.includes('Invalid status transition') && newStatus === 'accepted') {
        throw new Error(
          'Database migration required: Please run migration 20261117000000_department_acceptance_workflow.sql in the Supabase Dashboard SQL Editor to permit the "accepted" status transition.'
        );
      }
      throw new Error(error.message || 'Failed to update complaint status in database.');
    }

    // The database transaction queues a notification in the private outbox.
    // Do not invoke a client-visible function here: the delivery worker needs
    // provider credentials and must be deployed/configured independently.

    const updated = await this.getDepartmentComplaintByReference(departmentId, item.id);
    if (!updated) {
      throw new Error('Updated complaint could not be reloaded.');
    }

    return { success: true, complaint: updated };
  }

  async reviewAndAssignComplaint(
    complaintId: string,
    targetDepartmentId: DepartmentId,
    reviewNotes?: string
  ): Promise<{ success: boolean; complaint?: DepartmentComplaintView; error?: string }> {
    if (!isSupabaseConfigured() || !supabase) {
      return fallback.reviewAndAssignComplaint(complaintId, targetDepartmentId, reviewNotes);
    }

    const { error } = await supabase.rpc('staff_review_and_assign_complaint', {
      p_complaint_id: complaintId,
      p_target_department_id: targetDepartmentId,
      p_notes: reviewNotes || null,
    });

    if (error) {
      if (error.message?.includes('Could not find the function') || error.message?.includes('schema cache')) {
        throw new Error(
          'Database migration required: Please run migration 20261120000000_staff_classification_review_queue.sql in the Supabase Dashboard SQL Editor to enable staff classification review.'
        );
      }
      return {
        success: false,
        error: error.message || 'Failed to review and assign complaint in database.',
      };
    }

    const { data: updatedData } = await supabase
      .from('complaints')
      .select(COMPLAINT_SELECT_QUERY)
      .eq('id', complaintId)
      .maybeSingle();

    return {
      success: true,
      complaint: updatedData ? (mapComplaintRow(updatedData) as DepartmentComplaintView) : undefined,
    };
  }

  async overrideComplaintPriority(
    departmentId: DepartmentId,
    referenceNumber: string,
    newPriority: 'critical' | 'high' | 'normal' | 'low',
    reason: string
  ): Promise<{ success: boolean; complaint?: DepartmentComplaintView; error?: string }> {
    if (!isSupabaseConfigured() || !supabase) {
      return fallback.overrideComplaintPriority(departmentId, referenceNumber, newPriority, reason);
    }

    const item = await this.getDepartmentComplaintByReference(departmentId, referenceNumber);
    if (!item) {
      throw new Error(`Complaint ${referenceNumber} is not assigned to your department.`);
    }

    try {
      const { error } = await supabase.rpc('staff_override_complaint_priority', {
        p_complaint_id: item.id,
        p_new_priority: newPriority,
        p_reason: reason.trim(),
      });
      if (error) {
        console.warn('Supabase RPC staff_override_complaint_priority error, falling back:', error.message);
        return fallback.overrideComplaintPriority(departmentId, referenceNumber, newPriority, reason);
      }

      const refreshed = await this.getDepartmentComplaintByReference(departmentId, referenceNumber);
      return { success: true, complaint: refreshed ?? item };
    } catch (err: any) {
      console.warn('RPC invocation failed, using fallback:', err?.message);
      return fallback.overrideComplaintPriority(departmentId, referenceNumber, newPriority, reason);
    }
  }
}

export const supabaseComplaintService = new SupabaseComplaintService();
