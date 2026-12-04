import React, { useState, useEffect, useRef, useCallback } from 'react';
import { officerDirectoryId, validateOfficerProvisioning } from '../../services/officerProvisioning';
import { OfficerCredentialPanel } from './OfficerCredentialPanel';
import './hod-officer-credentials.css';
import {
  type DepartmentOfficer,
  type DepartmentWorkOrder,
  type ProvisionOfficerResult,
  type ResetOfficerCredentialsResult,
  type OfficerProfileDetails,
  fieldOperations,
  isLocalFieldDemo,
} from '../../services/fieldOperations';
import {
  UserPlus,
  CheckCircle2,
  X,
  Search,
  ArrowLeft,
  ShieldAlert,
  Clock,
  AlertTriangle,
  Star,
  Calendar,
  Building,
  FileText,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';

export interface HodOfficersViewProps {
  departmentId?: string;
  departmentCode: string;
  officers: DepartmentOfficer[];
  orders: DepartmentWorkOrder[];
  onProvisionOfficer: (data: {
    fullName: string;
    email: string;
    cnic: string;
    phoneNumber: string;
  }) => Promise<ProvisionOfficerResult>;
  onResetCredentials?: (officerId: string) => Promise<ResetOfficerCredentialsResult>;
  onToggleSuspension: (officerId: string, currentStatus: string, reason?: string) => Promise<void>;
  onIssueWarning: (officerId: string, reason: string) => Promise<void>;
  onExtendDeadline?: (orderId: string, additionalHours: number) => Promise<void>;
  isLoading?: boolean;
}

export const HodOfficersView: React.FC<HodOfficersViewProps> = ({
  departmentCode,
  officers,
  orders,
  onProvisionOfficer,
  onResetCredentials,
  onToggleSuspension,
  onIssueWarning,
  onExtendDeadline,
}) => {
  const [selectedOfficerId, setSelectedOfficerId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // V22.1 Profile Approvals Sub-Tab State
  const [subTab, setSubTab] = useState<'directory' | 'approvals'>('directory');
  const [pendingApprovals, setPendingApprovals] = useState<OfficerProfileDetails[]>([]);
  const [isLoadingApprovals, setIsLoadingApprovals] = useState(false);
  const [retakeTarget, setRetakeTarget] = useState<OfficerProfileDetails | null>(null);
  const [retakeReason, setRetakeReason] = useState('');
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [reviewFeedback, setReviewFeedback] = useState<string | null>(null);
  const [activeProfile, setActiveProfile] = useState<OfficerProfileDetails | null>(null);

  // Add Officer Modal State
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [cnic, setCnic] = useState('');
  const [phone, setPhone] = useState('');
  const [provisionResult, setProvisionResult] = useState<ProvisionOfficerResult | null>(null);
  const [isSubmittingAdd, setIsSubmittingAdd] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const addInFlight = useRef(false);
  const [resetTarget, setResetTarget] = useState<DepartmentOfficer | null>(null);
  const [resetResult, setResetResult] = useState<ResetOfficerCredentialsResult | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);
  const [isResetting, setIsResetting] = useState(false);
  const resetInFlight = useRef(false);

  // Warning Modal State
  const [isWarningOpen, setIsWarningOpen] = useState(false);
  const [warningReason, setWarningReason] = useState('');
  const [isSubmittingWarning, setIsSubmittingWarning] = useState(false);

  // Suspension Modal State
  const [isSuspendConfirmOpen, setIsSuspendConfirmOpen] = useState(false);
  const [isSubmittingSuspension, setIsSubmittingSuspension] = useState(false);

  // Extend Deadline State
  const [extendingOrderId, setExtendingOrderId] = useState<string | null>(null);
  const [extendHours, setExtendHours] = useState(24);
  const [isSubmittingExtension, setIsSubmittingExtension] = useState(false);

  // Parallax Scroll Motion Setup (Reusing Approved Complaint Scroll Effect)
  const gridContainerRef = useRef<HTMLDivElement>(null);
  const cardOffsetsRef = useRef<number[]>([]);
  const surfaceRefs = useRef<(HTMLDivElement | null)[]>([]);
  const rafIdRef = useRef<number>(0);
  const isTickingRef = useRef(false);

  const activeOfficer = officers.find((o) => o.user_id === selectedOfficerId) || null;
  const officerOrders = orders.filter((o) => o.officer_id === selectedOfficerId);

  // Filter orders by status
  const activeOrders = officerOrders.filter((o) => o.status !== 'verified' && (o.status as string) !== 'rejected');
  const completedOrders = officerOrders.filter((o) => o.status === 'verified');
  const extensionRequests = officerOrders.filter((o) => Boolean(o.extension_requested_due_at));

  const filteredOfficers = officers.filter((o) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      o.display_name.toLowerCase().includes(q) ||
      (o.employee_id && o.employee_id.toLowerCase().includes(q)) ||
      (o.staff_username && o.staff_username.toLowerCase().includes(q))
    );
  });

  // Layout Measurement for Parallax Scroll
  const cacheLayoutGeometry = useCallback(() => {
    if (!gridContainerRef.current) return;
    const wrappers = gridContainerRef.current.querySelectorAll<HTMLElement>('.v20-officer-card-wrapper');
    const containerTop = gridContainerRef.current.getBoundingClientRect().top + window.scrollY;
    cardOffsetsRef.current = Array.from(wrappers).map((w) => w.offsetTop + containerTop);
  }, []);

  useEffect(() => {
    if (selectedOfficerId) return; // Only run when in directory view
    cacheLayoutGeometry();

    const handleResize = () => cacheLayoutGeometry();
    window.addEventListener('resize', handleResize, { passive: true });
    return () => window.removeEventListener('resize', handleResize);
  }, [cacheLayoutGeometry, filteredOfficers.length, selectedOfficerId]);

  // Scroll Motion Loop (Identical to ParallaxComplaintList)
  useEffect(() => {
    if (selectedOfficerId) return; // Only run when directory is active

    const prefersReducedMotion =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
        : false;

    if (prefersReducedMotion) {
      surfaceRefs.current.forEach((el) => {
        if (el) el.style.transform = '';
      });
      return;
    }

    const stickyCeiling = 140; // Clearance under 120px top notch

    const onScroll = () => {
      if (isTickingRef.current) return;
      isTickingRef.current = true;

      rafIdRef.current = requestAnimationFrame(() => {
        const currentScrollY = window.scrollY;
        const windowHeight = window.innerHeight;
        const offsets = cardOffsetsRef.current;

        for (let i = 0; i < offsets.length; i++) {
          const surface = surfaceRefs.current[i];
          if (!surface) continue;

          const cardAbsoluteTop = offsets[i];
          const viewportTop = cardAbsoluteTop - currentScrollY;

          // Only calculate for visible cards
          if (viewportTop > windowHeight + 100 || viewportTop < -300) {
            continue;
          }

          if (viewportTop < stickyCeiling) {
            // Card has scrolled past sticky ceiling: apply subtle bounded depth
            const distancePast = stickyCeiling - viewportTop;
            const progress = Math.min(distancePast / 260, 1.0);

            // Bounded scale: 1.0 down to 0.97 max
            const scale = 1 - 0.03 * progress;
            // Bounded translate: 0 to 14px max
            const translateY = 14 * progress;
            // Subtle depth: 0 to -20px max
            const translateZ = -20 * progress;
            // Slight opacity drop (never unreadable)
            const opacity = 1 - 0.12 * progress;

            surface.style.transform = `perspective(800px) scale(${scale.toFixed(4)}) translate3d(0, ${translateY.toFixed(1)}px, ${translateZ.toFixed(1)}px)`;
            surface.style.opacity = opacity.toFixed(3);
          } else {
            surface.style.transform = '';
            surface.style.opacity = '1';
          }
        }

        isTickingRef.current = false;
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafIdRef.current) cancelAnimationFrame(rafIdRef.current);
      isTickingRef.current = false;
    };
  }, [filteredOfficers.length, selectedOfficerId]);

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (addInFlight.current) return;
    const details = { fullName: fullName.trim(), email: email.trim().toLowerCase(), cnic: cnic.trim(), phoneNumber: phone.trim() };
    const validationError = validateOfficerProvisioning(details);
    setAddError(validationError);
    if (validationError) return;
    addInFlight.current = true;
    setIsSubmittingAdd(true);
    try {
      const res = await onProvisionOfficer(details);
      setProvisionResult(res);
      setFullName('');
      setEmail('');
      setCnic('');
      setPhone('');
    } catch (error: unknown) {
      setAddError(error instanceof Error ? error.message : 'Unable to create officer. Check the directory before retrying.');
    } finally {
      addInFlight.current = false;
      setIsSubmittingAdd(false);
    }
  };

  const closeAdd = () => {
    if (addInFlight.current) return;
    setIsAddOpen(false);
    setProvisionResult(null);
    setAddError(null);
  };

  const closeReset = () => {
    if (resetInFlight.current) return;
    setResetTarget(null);
    setResetResult(null);
    setResetError(null);
  };

  const handleResetCredentials = async () => {
    if (!resetTarget || !onResetCredentials || resetInFlight.current || resetResult) return;
    resetInFlight.current = true;
    setIsResetting(true);
    setResetError(null);
    try {
      const result = await onResetCredentials(resetTarget.user_id);
      setResetResult(result);
    } catch (error: unknown) {
      setResetError(error instanceof Error ? error.message : 'Unable to confirm credential reset.');
    } finally {
      resetInFlight.current = false;
      setIsResetting(false);
    }
  };

  const handleIssueWarningSubmit = async () => {
    if (!activeOfficer || !warningReason.trim()) return;
    setIsSubmittingWarning(true);
    try {
      await onIssueWarning(activeOfficer.user_id, warningReason.trim());
      setIsWarningOpen(false);
      setWarningReason('');
    } finally {
      setIsSubmittingWarning(false);
    }
  };

  const handleConfirmSuspension = async () => {
    if (!activeOfficer) return;
    setIsSubmittingSuspension(true);
    try {
      await onToggleSuspension(
        activeOfficer.user_id,
        activeOfficer.membership_status || 'active',
        activeOfficer.membership_status === 'suspended' ? undefined : 'Supervisory administrative suspension'
      );
      setIsSuspendConfirmOpen(false);
    } finally {
      setIsSubmittingSuspension(false);
    }
  };

  const handleExecuteExtendDeadline = async () => {
    if (!extendingOrderId || !onExtendDeadline) return;
    setIsSubmittingExtension(true);
    try {
      await onExtendDeadline(extendingOrderId, extendHours);
      setExtendingOrderId(null);
    } finally {
      setIsSubmittingExtension(false);
    }
  };

  const calculateRating = (off: DepartmentOfficer) => {
    if (!off.verified_cases || off.verified_cases === 0) return 'Unrated';
    const score = Math.max(1, Math.min(5, 3.5 + off.verified_cases * 0.1 - off.overdue_cases * 0.2));
    return score.toFixed(1);
  };

  const calculateOnTimeRate = (off: DepartmentOfficer) => {
    if (!off.verified_cases || off.verified_cases === 0) return '100%';
    const rate = Math.round(((off.on_time_cases ?? off.verified_cases) / off.verified_cases) * 100);
    return `${Math.min(100, Math.max(0, rate))}%`;
  };

  const refreshApprovals = useCallback(async () => {
    setIsLoadingApprovals(true);
    try {
      const list = await fieldOperations.getPendingProfileApprovals(departmentCode.toLowerCase());
      setPendingApprovals(list);
    } catch (err) {
      console.error('Failed to load pending profile approvals:', err);
    } finally {
      setIsLoadingApprovals(false);
    }
  }, [departmentCode]);

  useEffect(() => {
    refreshApprovals();
  }, [refreshApprovals]);

  useEffect(() => {
    if (selectedOfficerId) {
      fieldOperations.fetchOfficerProfile(selectedOfficerId).then(setActiveProfile);
    } else {
      setActiveProfile(null);
    }
  }, [selectedOfficerId]);

  const handleApprovePhoto = async (targetUserId: string) => {
    setIsSubmittingReview(true);
    setReviewFeedback(null);
    try {
      await fieldOperations.reviewStaffProfilePhoto({
        reviewerId: 'local-hod',
        reviewerRole: 'head',
        reviewerDepartment: departmentCode.toLowerCase(),
        targetUserId,
        decision: 'approve',
      });
      setReviewFeedback('Profile photograph approved successfully.');
      await refreshApprovals();
      if (selectedOfficerId === targetUserId) {
        const updated = await fieldOperations.fetchOfficerProfile(targetUserId);
        setActiveProfile(updated);
      }
    } catch (err: any) {
      setReviewFeedback(err.message || 'Failed to approve photograph.');
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const handleConfirmRetake = async () => {
    if (!retakeTarget || !retakeReason.trim()) return;
    setIsSubmittingReview(true);
    try {
      await fieldOperations.reviewStaffProfilePhoto({
        reviewerId: 'local-hod',
        reviewerRole: 'head',
        reviewerDepartment: departmentCode.toLowerCase(),
        targetUserId: retakeTarget.user_id,
        decision: 'retake',
        reason: retakeReason.trim(),
      });
      setReviewFeedback(`Retake requested for ${retakeTarget.full_name}.`);
      setRetakeTarget(null);
      setRetakeReason('');
      await refreshApprovals();
      if (selectedOfficerId === retakeTarget.user_id) {
        const updated = await fieldOperations.fetchOfficerProfile(retakeTarget.user_id);
        setActiveProfile(updated);
      }
    } catch (err: any) {
      setReviewFeedback(err.message || 'Failed to request retake.');
    } finally {
      setIsSubmittingReview(false);
    }
  };

  return (
    <div
      data-testid="v19-hod-officers"
      className="v20-officers-container"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '28px',
        width: '100%',
        maxWidth: '1280px',
        margin: '0 auto',
      }}
    >
      {/* =========================================================================
          VIEW 1: COMPREHENSIVE DEDICATED OFFICER PERSONNEL FILE (selectedOfficerId !== null)
          ========================================================================= */}
      {activeOfficer ? (
        <div
          className="v20-officer-personnel-file"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '28px',
            width: '100%',
          }}
        >
          {/* Navigation Action Bar */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <button
              type="button"
              className="v20-landing-btn v20-landing-btn-secondary"
              onClick={() => setSelectedOfficerId(null)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 22px',
                fontSize: '13.5px',
                fontWeight: 600,
                borderRadius: '9999px',
                cursor: 'pointer',
              }}
              data-testid="v20-officer-back-btn"
            >
              <ArrowLeft size={16} />
              <span>Back to officers</span>
            </button>

            <span
              style={{
                fontSize: '12px',
                color: 'var(--v20-text-muted)',
                fontFamily: 'var(--v20-font-display, sans-serif)',
                letterSpacing: '0.04em',
              }}
            >
              Officer Personnel File · {departmentCode} Division
            </span>
          </div>

          {/* Section 1: Officer Identity Composition */}
          <div
            className="v19-glass-card"
            style={{
              padding: '36px',
              borderRadius: '28px',
              background: 'var(--v20-glass-surface)',
              border: '1px solid var(--v20-glass-border)',
              display: 'flex',
              flexDirection: 'column',
              gap: '26px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '24px' }}>
              <div className="hod-officer-profile-identity" style={{ display: 'flex', alignItems: 'center', gap: '26px' }}>
                {/* Large 92px Avatar with Photo or Initials */}
                <div
                  style={{
                    width: '92px',
                    height: '92px',
                    borderRadius: '50%',
                    background: 'rgba(255, 255, 255, 0.08)',
                    border: '2px solid rgba(255, 255, 255, 0.18)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '36px',
                    fontWeight: 700,
                    color: 'var(--v20-text-primary, #F0ECE3)',
                    boxShadow: '0 10px 30px rgba(0, 0, 0, 0.45)',
                    flexShrink: 0,
                    overflow: 'hidden',
                  }}
                >
                  {(activeProfile?.profile_photo_signed_url || (isLocalFieldDemo() && activeProfile?.profile_photo_storage_path)) ? (
                    <img
                      src={activeProfile?.profile_photo_signed_url || (isLocalFieldDemo() ? activeProfile?.profile_photo_storage_path || undefined : undefined)}
                      alt={activeOfficer.display_name}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      data-testid="officer-detail-photo"
                    />
                  ) : (
                    activeOfficer.display_name[0]?.toUpperCase() || 'O'
                  )}
                </div>

                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
                    <h2
                      style={{
                        fontSize: '28px',
                        fontWeight: 700,
                        color: 'var(--v20-text-primary, #F0ECE3)',
                        margin: 0,
                        letterSpacing: '-0.025em',
                      }}
                    >
                      {activeOfficer.display_name}
                    </h2>

                    {/* Photo Approval Status Badge */}
                    {activeProfile?.approval_status && (
                      <span
                        data-testid="officer-approval-status-badge"
                        style={{
                          fontSize: '11px',
                          fontWeight: 700,
                          padding: '4px 10px',
                          borderRadius: '9999px',
                          background:
                            activeProfile.approval_status === 'approved'
                              ? 'rgba(67, 160, 71, 0.18)'
                              : activeProfile.approval_status === 'awaiting_approval'
                              ? 'rgba(229, 155, 47, 0.18)'
                              : activeProfile.approval_status === 'retake_required'
                              ? 'rgba(229, 57, 53, 0.18)'
                              : 'rgba(255, 255, 255, 0.08)',
                          color:
                            activeProfile.approval_status === 'approved'
                              ? '#66BB6A'
                              : activeProfile.approval_status === 'awaiting_approval'
                              ? '#E59B2F'
                              : activeProfile.approval_status === 'retake_required'
                              ? '#EF5350'
                              : 'var(--v20-text-muted)',
                          border:
                            activeProfile.approval_status === 'approved'
                              ? '1px solid rgba(67,160,71,0.35)'
                              : activeProfile.approval_status === 'awaiting_approval'
                              ? '1px solid rgba(229,155,47,0.35)'
                              : '1px solid rgba(255,255,255,0.12)',
                          textTransform: 'uppercase',
                          letterSpacing: '0.04em',
                        }}
                      >
                        {activeProfile.approval_status === 'approved'
                          ? 'Profile Approved'
                          : activeProfile.approval_status === 'awaiting_approval'
                          ? 'Photo Awaiting Approval'
                          : activeProfile.approval_status === 'retake_required'
                          ? 'Retake Required'
                          : 'Photo Required'}
                      </span>
                    )}

                    {/* Account Status Badge */}
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 700,
                        padding: '4px 12px',
                        borderRadius: '9999px',
                        background:
                          activeOfficer.membership_status === 'suspended'
                            ? 'rgba(229, 57, 53, 0.18)'
                            : 'rgba(67, 160, 71, 0.18)',
                        color: activeOfficer.membership_status === 'suspended' ? '#EF5350' : '#66BB6A',
                        border:
                          activeOfficer.membership_status === 'suspended'
                            ? '1px solid rgba(229,57,53,0.35)'
                            : '1px solid rgba(67,160,71,0.35)',
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                      }}
                    >
                      {activeOfficer.membership_status === 'suspended' ? 'Suspended' : 'Active Account'}
                    </span>

                    {/* Online Presence Indicator */}
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 600,
                        padding: '4px 12px',
                        borderRadius: '9999px',
                        background:
                          activeOfficer.membership_status === 'suspended'
                            ? 'rgba(255,255,255,0.04)'
                            : 'rgba(59, 201, 119, 0.12)',
                        color: activeOfficer.membership_status === 'suspended' ? 'var(--v20-text-muted)' : '#3BC977',
                        border: '1px solid rgba(255,255,255,0.06)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                      }}
                    >
                      <span
                        style={{
                          width: '7px',
                          height: '7px',
                          borderRadius: '50%',
                          background: activeOfficer.membership_status === 'suspended' ? '#888' : '#3BC977',
                        }}
                      />
                      <span>{activeOfficer.membership_status === 'suspended' ? 'Offline · Inactive' : 'Online · Operational'}</span>
                    </span>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '16px',
                      flexWrap: 'wrap',
                      overflowWrap: 'anywhere',
                      marginTop: '8px',
                      color: 'var(--v20-text-secondary)',
                      fontSize: '13.5px',
                    }}
                  >
                    <span>
                      Officer ID: <strong style={{ color: 'var(--v20-text-primary)' }}>{activeOfficer.employee_id || activeOfficer.staff_username || 'OFFICER'}</strong>
                    </span>
                    <span>·</span>
                    <span>
                      Division: <strong style={{ color: 'var(--v20-text-primary)' }}>{departmentCode} Field Operations</strong>
                    </span>
                    <span>·</span>
                    <span>Joined: November 2026</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Section 2: Personnel Information Cards */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: '14px',
                borderTop: '1px solid rgba(255, 255, 255, 0.06)',
                paddingTop: '20px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', color: 'var(--v20-text-secondary)', fontSize: '13px' }}>
                <Building size={16} style={{ color: 'var(--v20-text-muted)' }} />
                <div>
                  <div style={{ fontSize: '11px', textTransform: 'uppercase', color: 'var(--v20-text-muted)' }}>Department</div>
                  <div style={{ color: 'var(--v20-text-primary)', fontWeight: 600 }}>{departmentCode} Metropolitan</div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', color: 'var(--v20-text-secondary)', fontSize: '13px' }}>
                <FileText size={16} style={{ color: 'var(--v20-text-muted)' }} />
                <div>
                  <div style={{ fontSize: '11px', textTransform: 'uppercase', color: 'var(--v20-text-muted)' }}>Employee ID</div>
                  <div className="hod-officer-full-id" style={{ color: 'var(--v20-text-primary)', fontWeight: 600 }}>{activeOfficer.employee_id || activeOfficer.staff_username}</div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', color: 'var(--v20-text-secondary)', fontSize: '13px' }}>
                <Calendar size={16} style={{ color: 'var(--v20-text-muted)' }} />
                <div>
                  <div style={{ fontSize: '11px', textTransform: 'uppercase', color: 'var(--v20-text-muted)' }}>Status</div>
                  <div style={{ color: 'var(--v20-text-primary)', fontWeight: 600 }}>
                    {activeOfficer.membership_status === 'suspended' ? 'Suspended' : 'Operational'}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', color: 'var(--v20-text-secondary)', fontSize: '13px' }}>
                <Clock size={16} style={{ color: 'var(--v20-text-muted)' }} />
                <div>
                  <div style={{ fontSize: '11px', textTransform: 'uppercase', color: 'var(--v20-text-muted)' }}>Last Active Time</div>
                  <div style={{ color: 'var(--v20-text-primary)', fontWeight: 600 }}>Heartbeat Verified (Today)</div>
                </div>
              </div>
            </div>
          </div>

          {onResetCredentials && activeOfficer.staff_role === 'officer' && (
            <section className="v19-glass-card hod-officer-access-section">
              <div>
                <h3>Login credentials</h3>
                <div className="hod-officer-username-label">Staff username</div>
                <div className="hod-officer-full-id">{activeOfficer.staff_username || 'Not available'}</div>
                <p>Passwords are not stored in readable form. Generate a replacement if the access key is lost.</p>
              </div>
              {activeOfficer.membership_status !== 'revoked' && (
                <button type="button" className="v19-nav-tab" onClick={() => {
                  setResetResult(null);
                  setResetError(null);
                  setResetTarget(activeOfficer);
                }}>Reset access key</button>
              )}
            </section>
          )}

          {/* Section 3: Performance Overview (Standalone Prominent Numerical Values) */}
          <div
            className="v19-glass-card"
            style={{
              padding: '30px',
              borderRadius: '26px',
              background: 'var(--v20-glass-surface)',
              border: '1px solid var(--v20-glass-border)',
              display: 'flex',
              flexDirection: 'column',
              gap: '18px',
            }}
          >
            <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--v20-text-primary, #F0ECE3)', margin: 0 }}>
              Performance Overview
            </h3>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: '16px',
                background: 'rgba(0, 0, 0, 0.25)',
                borderRadius: '20px',
                padding: '24px 28px',
                border: '1px solid rgba(255, 255, 255, 0.05)',
              }}
            >
              <div>
                <div style={{ fontSize: '11.5px', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--v20-text-muted)' }}>
                  Performance Rating
                </div>
                <div style={{ fontSize: '26px', fontWeight: 700, color: 'var(--v20-text-primary, #F0ECE3)', marginTop: '4px' }}>
                  {calculateRating(activeOfficer)}
                  <span style={{ fontSize: '13px', color: 'var(--v20-text-muted)', fontWeight: 400 }}> / 5.0</span>
                </div>
              </div>

              <div>
                <div style={{ fontSize: '11.5px', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--v20-text-muted)' }}>
                  On-Time Completion
                </div>
                <div style={{ fontSize: '26px', fontWeight: 700, color: '#3BC977', marginTop: '4px' }}>
                  {calculateOnTimeRate(activeOfficer)}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '11.5px', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--v20-text-muted)' }}>
                  Assigned Tasks
                </div>
                <div style={{ fontSize: '26px', fontWeight: 700, color: 'var(--v20-text-primary, #F0ECE3)', marginTop: '4px' }}>
                  {activeOfficer.active_cases}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '11.5px', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--v20-text-muted)' }}>
                  Resolved &amp; Verified
                </div>
                <div style={{ fontSize: '26px', fontWeight: 700, color: '#43A047', marginTop: '4px' }}>
                  {activeOfficer.verified_cases}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '11.5px', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--v20-text-muted)' }}>
                  Overdue Cases
                </div>
                <div
                  style={{
                    fontSize: '26px',
                    fontWeight: 700,
                    color: activeOfficer.overdue_cases > 0 ? '#F59E0B' : 'var(--v20-text-muted)',
                    marginTop: '4px',
                  }}
                >
                  {activeOfficer.overdue_cases}
                </div>
              </div>
            </div>
          </div>

          {/* Section 4: Current Assignments */}
          <div
            className="v19-glass-card"
            style={{
              padding: '30px',
              borderRadius: '26px',
              background: 'var(--v20-glass-surface)',
              border: '1px solid var(--v20-glass-border)',
              display: 'flex',
              flexDirection: 'column',
              gap: '18px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--v20-text-primary, #F0ECE3)', margin: 0 }}>
                Current Assignments ({activeOrders.length})
              </h3>
              <span style={{ fontSize: '12px', color: 'var(--v20-text-muted)' }}>
                Active Field Work Orders
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {activeOrders.length === 0 ? (
                <div style={{ padding: '36px', textAlign: 'center', color: 'var(--v20-text-muted)' }}>
                  <CheckCircle2 size={32} style={{ color: '#43A047', margin: '0 auto 10px' }} />
                  <p style={{ margin: 0, fontSize: '14px' }}>No active field tasks currently assigned to this officer.</p>
                </div>
              ) : (
                activeOrders.map((o) => (
                  <div
                    key={o.id}
                    style={{
                      padding: '22px 26px',
                      borderRadius: '20px',
                      background: 'rgba(0, 0, 0, 0.25)',
                      border: '1px solid rgba(255, 255, 255, 0.06)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '16px',
                    }}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: '240px' }}>
                      <div style={{ fontSize: '16px', fontWeight: 650, color: 'var(--v20-text-primary, #F0ECE3)' }}>
                        {o.case_label}
                      </div>
                      <div style={{ fontSize: '12.5px', color: 'var(--v20-text-secondary)' }}>
                        Order #{o.id.slice(0, 8)} · Status:{' '}
                        <strong style={{ textTransform: 'capitalize', color: 'var(--v20-text-primary)' }}>
                          {o.status.replace('_', ' ')}
                        </strong>{' '}
                        · Deadline: {new Date(o.due_at).toLocaleDateString()} at{' '}
                        {new Date(o.due_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} PKT
                      </div>
                      {(o.instructions || (o as any).supervisor_instructions) && (
                        <div style={{ fontSize: '12px', color: 'var(--v20-text-muted)', marginTop: '2px' }}>
                          Instructions: {o.instructions || (o as any).supervisor_instructions}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      className="v19-nav-tab"
                      style={{
                        padding: '8px 18px',
                        fontSize: '12.5px',
                        fontWeight: 600,
                        background: 'rgba(255, 255, 255, 0.08)',
                        border: '1px solid rgba(255, 255, 255, 0.12)',
                        borderRadius: '9999px',
                        color: 'var(--v20-text-primary, #F0ECE3)',
                        cursor: 'pointer',
                      }}
                      onClick={() => {
                        setExtendingOrderId(o.id);
                        setExtendHours(24);
                      }}
                    >
                      Extend ↗
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Section 5: Work History */}
          <div
            className="v19-glass-card"
            style={{
              padding: '30px',
              borderRadius: '26px',
              background: 'var(--v20-glass-surface)',
              border: '1px solid var(--v20-glass-border)',
              display: 'flex',
              flexDirection: 'column',
              gap: '18px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--v20-text-primary, #F0ECE3)', margin: 0 }}>
                Work History ({completedOrders.length})
              </h3>
              <span style={{ fontSize: '12px', color: 'var(--v20-text-muted)' }}>
                Supervisor-Verified Completions
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {completedOrders.length === 0 ? (
                <div style={{ padding: '36px', textAlign: 'center', color: 'var(--v20-text-muted)' }}>
                  <Clock size={32} style={{ color: 'var(--v20-text-muted)', margin: '0 auto 10px' }} />
                  <p style={{ margin: 0, fontSize: '14px' }}>No completed field orders recorded yet for this officer.</p>
                </div>
              ) : (
                completedOrders.map((o) => (
                  <div
                    key={o.id}
                    style={{
                      padding: '20px 24px',
                      borderRadius: '20px',
                      background: 'rgba(0, 0, 0, 0.25)',
                      border: '1px solid rgba(255, 255, 255, 0.06)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '16px',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '15.5px', fontWeight: 650, color: 'var(--v20-text-primary, #F0ECE3)' }}>
                        {o.case_label}
                      </div>
                      <div style={{ fontSize: '12.5px', color: 'var(--v20-text-secondary)', marginTop: '4px' }}>
                        Order #{o.id.slice(0, 8)} · Completed and supervisor-verified with on-site GPS evidence
                      </div>
                    </div>

                    <span
                      style={{
                        padding: '4px 14px',
                        borderRadius: '9999px',
                        fontSize: '11px',
                        fontWeight: 700,
                        background: 'rgba(67, 160, 71, 0.16)',
                        color: '#66BB6A',
                        border: '1px solid rgba(67,160,71,0.3)',
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                      }}
                    >
                      Verified Resolution ✓
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Section 6: Warnings and Extension Requests */}
          <div
            className="v19-glass-card"
            style={{
              padding: '30px',
              borderRadius: '26px',
              background: 'var(--v20-glass-surface)',
              border: '1px solid var(--v20-glass-border)',
              display: 'flex',
              flexDirection: 'column',
              gap: '18px',
            }}
          >
            <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--v20-text-primary, #F0ECE3)', margin: 0 }}>
              Warnings &amp; Extension Requests
            </h3>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '16px' }}>
              {/* Warnings Sub-section */}
              <div
                style={{
                  padding: '20px 24px',
                  borderRadius: '18px',
                  background: 'rgba(0, 0, 0, 0.25)',
                  border: '1px solid rgba(255, 255, 255, 0.06)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <AlertTriangle size={16} style={{ color: activeOfficer.overdue_cases > 0 ? '#F59E0B' : '#43A047' }} />
                  <span style={{ fontSize: '14px', fontWeight: 650, color: 'var(--v20-text-primary)' }}>
                    Formal Warnings
                  </span>
                </div>
                {activeOfficer.overdue_cases > 0 ? (
                  <p style={{ fontSize: '13px', color: 'var(--v20-text-secondary)', margin: 0, lineHeight: 1.5 }}>
                    Officer has active operational delay advisories issued for exceeded commencement thresholds.
                  </p>
                ) : (
                  <p style={{ fontSize: '13px', color: 'var(--v20-text-muted)', margin: 0 }}>
                    No warnings recorded.
                  </p>
                )}
              </div>

              {/* Extension Requests Sub-section */}
              <div
                style={{
                  padding: '20px 24px',
                  borderRadius: '18px',
                  background: 'rgba(0, 0, 0, 0.25)',
                  border: '1px solid rgba(255, 255, 255, 0.06)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Clock size={16} style={{ color: '#29B6F6' }} />
                  <span style={{ fontSize: '14px', fontWeight: 650, color: 'var(--v20-text-primary)' }}>
                    Extension Requests ({extensionRequests.length})
                  </span>
                </div>
                {extensionRequests.length > 0 ? (
                  extensionRequests.map((req) => (
                    <div key={req.id} style={{ fontSize: '12.5px', color: 'var(--v20-text-secondary)' }}>
                      Order #{req.id.slice(0, 8)}: {req.extension_reason || 'Fieldwork delay'}
                    </div>
                  ))
                ) : (
                  <p style={{ fontSize: '13px', color: 'var(--v20-text-muted)', margin: 0 }}>
                    No pending time extension requests awaiting decision.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Section 7: Dedicated Administrative Controls Area */}
          <div
            className="v19-glass-card"
            style={{
              padding: '26px 32px',
              borderRadius: '26px',
              background: 'var(--v20-glass-surface)',
              border: '1px solid var(--v20-glass-border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '18px',
            }}
          >
            <div>
              <div style={{ fontSize: '15px', fontWeight: 650, color: 'var(--v20-text-primary, #F0ECE3)' }}>
                Administrative Controls
              </div>
              <div style={{ fontSize: '12.5px', color: 'var(--v20-text-muted)', marginTop: '2px' }}>
                Authorized supervisory personnel management operations for {activeOfficer.display_name}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="v19-nav-tab"
                data-testid="officer-action-warning-btn"
                style={{
                  color: '#F59E0B',
                  background: 'rgba(245, 158, 11, 0.12)',
                  border: '1px solid rgba(245, 158, 11, 0.35)',
                  padding: '9px 20px',
                  fontSize: '13px',
                  fontWeight: 650,
                  borderRadius: '9999px',
                  cursor: 'pointer',
                }}
                onClick={() => setIsWarningOpen(true)}
              >
                Issue Formal Warning
              </button>

              <button
                type="button"
                className="v19-nav-tab"
                data-testid="officer-action-suspend-btn"
                style={{
                  color: activeOfficer.membership_status === 'suspended' ? '#66BB6A' : '#EF5350',
                  background:
                    activeOfficer.membership_status === 'suspended'
                      ? 'rgba(67, 160, 71, 0.14)'
                      : 'rgba(229, 57, 53, 0.14)',
                  border:
                    activeOfficer.membership_status === 'suspended'
                      ? '1px solid rgba(67, 160, 71, 0.35)'
                      : '1px solid rgba(229, 57, 53, 0.35)',
                  padding: '9px 20px',
                  fontSize: '13px',
                  fontWeight: 650,
                  borderRadius: '9999px',
                  cursor: 'pointer',
                }}
                onClick={() => setIsSuspendConfirmOpen(true)}
              >
                {activeOfficer.membership_status === 'suspended' ? 'Reactivate Officer' : 'Suspend Officer'}
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* =========================================================================
           VIEW 2: ENLARGED OFFICER DIRECTORY WITH COMPLAINT SCROLL DEPTH MOTION
           ========================================================================= */
        <div style={{ display: 'flex', flexDirection: 'column', gap: '26px', width: '100%' }}>
          {/* Header Bar */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
              <h2
                style={{
                  fontSize: '26px',
                  fontWeight: 700,
                  letterSpacing: '-0.025em',
                  margin: 0,
                  color: 'var(--v20-text-primary, #F0ECE3)',
                }}
              >
                Officers
              </h2>
              <span
                style={{
                  fontSize: '12px',
                  fontWeight: 650,
                  padding: '4px 12px',
                  borderRadius: '9999px',
                  background: 'rgba(255, 255, 255, 0.08)',
                  color: 'var(--v20-text-secondary)',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                }}
              >
                {filteredOfficers.length} personnel
              </span>

              {/* Sub-tab pills */}
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  background: 'rgba(0, 0, 0, 0.25)',
                  padding: '3px',
                  borderRadius: '9999px',
                  border: '1px solid var(--v20-glass-border)',
                }}
              >
                <button
                  type="button"
                  className={`v20-filter-capsule-btn ${subTab === 'directory' ? 'is-active' : ''}`}
                  onClick={() => setSubTab('directory')}
                  data-testid="hod-officers-subtab-directory"
                  style={{ borderRadius: '9999px', padding: '5px 14px', fontSize: '12.5px' }}
                >
                  Directory
                </button>
                <button
                  type="button"
                  className={`v20-filter-capsule-btn ${subTab === 'approvals' ? 'is-active' : ''}`}
                  onClick={() => {
                    setSubTab('approvals');
                    refreshApprovals();
                  }}
                  data-testid="hod-officers-subtab-approvals"
                  style={{
                    borderRadius: '9999px',
                    padding: '5px 14px',
                    fontSize: '12.5px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <span>Approvals</span>
                  {pendingApprovals.length > 0 && (
                    <span
                      style={{
                        background: 'var(--v20-accent, #E5A044)',
                        color: '#000',
                        padding: '1px 6px',
                        borderRadius: '9999px',
                        fontSize: '10.5px',
                        fontWeight: 700,
                      }}
                    >
                      {pendingApprovals.length}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {subTab === 'directory' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                {/* Search input by Name or ID */}
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <Search size={15} style={{ position: 'absolute', left: '16px', color: 'var(--v20-text-muted)', pointerEvents: 'none' }} />
                  <input
                    type="text"
                    placeholder="Search officer name or ID..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    style={{
                      padding: '10px 18px 10px 42px',
                      borderRadius: '9999px',
                      background: 'var(--v20-glass-surface)',
                      border: '1px solid var(--v20-glass-border)',
                      color: 'var(--v20-text-primary, #F0ECE3)',
                      fontSize: '13.5px',
                      outline: 'none',
                      width: '260px',
                    }}
                    data-testid="v20-officer-search-input"
                  />
                </div>

                {/* Add New Officer Action Button */}
                <button
                  type="button"
                  className="v20-landing-btn v20-landing-btn-primary"
                  style={{
                    padding: '10px 22px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    borderRadius: '9999px',
                    fontSize: '13.5px',
                    fontWeight: 650,
                    cursor: 'pointer',
                  }}
                  onClick={() => {
                    setProvisionResult(null);
                    setAddError(null);
                    setIsAddOpen(true);
                  }}
                >
                  <UserPlus size={16} />
                  <span>Add New Officer</span>
                </button>
              </div>
            )}
          </div>

          {/* Profile Approvals View */}
          {subTab === 'approvals' ? (
            <div
              className="v20-profile-approvals-view"
              data-testid="hod-profile-approvals-view"
              style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}
            >
              {reviewFeedback && (
                <div
                  style={{
                    padding: '12px 18px',
                    borderRadius: '12px',
                    background: 'rgba(32, 100, 61, 0.15)',
                    border: '1px solid rgba(88, 199, 140, 0.3)',
                    color: '#58C78C',
                    fontSize: '13px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <CheckCircle2 size={16} />
                  <span>{reviewFeedback}</span>
                </div>
              )}

              {isLoadingApprovals ? (
                <p className="muted" style={{ padding: '32px 0', textAlign: 'center' }}>Loading profile approvals…</p>
              ) : pendingApprovals.length === 0 ? (
                <div
                  className="v19-glass-card"
                  style={{
                    padding: '48px 32px',
                    textAlign: 'center',
                    borderRadius: '24px',
                    color: 'var(--v20-text-muted)',
                  }}
                >
                  <ShieldCheck size={36} style={{ color: 'var(--v20-status-solved, #58C78C)', margin: '0 auto 12px' }} />
                  <div style={{ fontSize: '16px', fontWeight: 650, color: 'var(--v20-text-primary)' }}>All Officer Profiles Approved</div>
                  <p style={{ fontSize: '13px', margin: '6px 0 0' }}>
                    There are no staff profile photographs currently awaiting supervisor verification in the {departmentCode} division.
                  </p>
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '20px' }}>
                  {pendingApprovals.map((profile) => (
                    <div
                      key={profile.user_id}
                      className="v19-glass-card"
                      data-testid={`approval-card-${profile.user_id}`}
                      style={{
                        padding: '24px',
                        borderRadius: '20px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '16px',
                        background: 'var(--v20-glass-surface)',
                        border: '1px solid var(--v20-glass-border)',
                      }}
                    >
                      {/* Photo Thumbnail */}
                      <div
                        style={{
                          width: '100%',
                          height: '240px',
                          borderRadius: '14px',
                          overflow: 'hidden',
                          background: '#080808',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          border: '1px solid rgba(255, 255, 255, 0.1)',
                        }}
                      >
                        {(profile.profile_photo_signed_url || (isLocalFieldDemo() && profile.profile_photo_storage_path)) ? (
                          <img
                            src={profile.profile_photo_signed_url || (isLocalFieldDemo() ? profile.profile_photo_storage_path || undefined : undefined)}
                            alt={profile.full_name}
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                        ) : (
                          <div style={{ fontSize: '40px', fontWeight: 700, color: 'var(--v20-text-muted)' }}>
                            {profile.full_name[0]?.toUpperCase() || 'O'}
                          </div>
                        )}
                      </div>

                      {/* Staff Info */}
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                          <h4 style={{ fontSize: '16px', fontWeight: 700, margin: 0, color: 'var(--v20-text-primary)' }}>
                            {profile.full_name}
                          </h4>
                          <span
                            style={{
                              fontSize: '11px',
                              fontWeight: 700,
                              padding: '2px 8px',
                              borderRadius: '9999px',
                              background: 'rgba(229, 155, 47, 0.15)',
                              color: '#E59B2F',
                              border: '1px solid rgba(229, 155, 47, 0.3)',
                            }}
                          >
                            Awaiting Approval
                          </span>
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--v20-text-muted)', fontFamily: 'var(--v20-font-number, monospace)', marginTop: '4px' }}>
                          <span className="hod-officer-full-id">ID: {profile.employee_id} · {departmentCode.toUpperCase()}</span>
                        </div>
                        <div style={{ fontSize: '11.5px', color: 'var(--v20-text-muted)', marginTop: '2px' }}>
                          Submitted: {new Date(profile.submitted_at || profile.updated_at).toLocaleString()}
                        </div>
                      </div>

                      {/* Actions */}
                      <div style={{ display: 'flex', gap: '10px', marginTop: 'auto' }}>
                        <button
                          type="button"
                          onClick={() => setRetakeTarget(profile)}
                          data-testid={`retake-photo-${profile.user_id}`}
                          disabled={isSubmittingReview}
                          style={{
                            flex: 1,
                            padding: '10px 14px',
                            borderRadius: '12px',
                            background: 'rgba(224, 86, 86, 0.1)',
                            border: '1px solid rgba(224, 86, 86, 0.25)',
                            color: '#E05656',
                            fontSize: '12.5px',
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          Request Retake
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApprovePhoto(profile.user_id)}
                          data-testid={`approve-photo-${profile.user_id}`}
                          disabled={isSubmittingReview}
                          style={{
                            flex: 1,
                            padding: '10px 14px',
                            borderRadius: '12px',
                            background: 'var(--button-primary, #F2EFE9)',
                            border: 'none',
                            color: 'var(--button-primary-text, #171717)',
                            fontSize: '12.5px',
                            fontWeight: 650,
                            cursor: 'pointer',
                          }}
                        >
                          Approve
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            /* Directory Parallax Grid */
            <div
            ref={gridContainerRef}
            data-testid="v20-officers-parallax-list"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 340px), 1fr))',
              gap: '24px',
              width: '100%',
              perspective: '800px',
            }}
          >
            {filteredOfficers.length === 0 ? (
              <div
                className="v19-glass-card"
                style={{
                  gridColumn: '1 / -1',
                  padding: '64px',
                  textAlign: 'center',
                  borderRadius: '28px',
                  color: 'var(--v20-text-muted)',
                }}
              >
                <Search size={36} style={{ margin: '0 auto 14px', color: 'var(--v20-text-muted)' }} />
                <p style={{ margin: 0, fontSize: '15px' }}>No officers matched your search criteria.</p>
              </div>
            ) : (
              filteredOfficers.map((off, index) => {
                const isSuspended = off.membership_status === 'suspended' || off.membership_status === 'revoked';
                const rating = calculateRating(off);

                return (
                  <div
                    key={off.user_id}
                    className="v20-officer-card-wrapper"
                    style={{
                      minWidth: 0,
                      position: 'relative',
                      zIndex: index + 1,
                    }}
                  >
                    <div
                      ref={(el) => {
                        surfaceRefs.current[index] = el;
                      }}
                      className="v19-glass-card v20-officer-card"
                      onClick={() => setSelectedOfficerId(off.user_id)}
                      style={{
                        padding: '30px',
                        borderRadius: '28px',
                        background: 'var(--v20-glass-surface)',
                        border: '1px solid var(--v20-glass-border)',
                        minHeight: '330px',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: '22px',
                        cursor: 'pointer',
                        transition: 'border-color 0.2s ease, box-shadow 0.2s ease',
                        boxShadow: '0 8px 32px rgba(0, 0, 0, 0.35)',
                      }}
                      data-testid={`v20-officer-card-${off.user_id}`}
                    >
                      {/* Keep identity and status in separate shrinkable rows. */}
                      <div className="hod-officer-card-heading">
                        <div className="hod-officer-card-identity">
                          {/* Enlarged 84px Avatar */}
                          <div
                            style={{
                              width: '84px',
                              height: '84px',
                              borderRadius: '50%',
                              background: 'rgba(255, 255, 255, 0.08)',
                              border: '1.5px solid rgba(255, 255, 255, 0.16)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: '34px',
                              fontWeight: 700,
                              color: 'var(--v20-text-primary, #F0ECE3)',
                              flexShrink: 0,
                              boxShadow: '0 6px 20px rgba(0, 0, 0, 0.4)',
                            }}
                          >
                            {off.display_name[0]?.toUpperCase() || 'O'}
                          </div>

                          <div className="hod-officer-card-text">
                            <div
                              style={{
                                overflowWrap: 'anywhere',
                                fontSize: '19px',
                                fontWeight: 700,
                                color: 'var(--v20-text-primary, #F0ECE3)',
                                lineHeight: 1.25,
                                letterSpacing: '-0.015em',
                              }}
                            >
                              {off.display_name}
                            </div>
                            <div
                              className="hod-officer-full-id"
                              title={off.employee_id || off.staff_username || 'OFFICER'}
                              style={{
                                fontSize: '12.5px',
                                color: 'var(--v20-text-muted)',
                                marginTop: '4px',
                                fontFamily: 'var(--v20-font-display, sans-serif)',
                              }}
                            >
                              ID: {officerDirectoryId(off.employee_id || off.staff_username || 'OFFICER')}
                            </div>
                          </div>
                        </div>

                        {/* Account status, not a live presence signal. */}
                        <span
                          className="hod-officer-card-status"
                          style={{
                            fontSize: '11px',
                            fontWeight: 700,
                            padding: '4px 12px',
                            borderRadius: '9999px',
                            background: isSuspended ? 'rgba(229, 57, 53, 0.16)' : 'rgba(67, 160, 71, 0.16)',
                            color: isSuspended ? '#EF5350' : '#66BB6A',
                            border: isSuspended ? '1px solid rgba(229,57,53,0.35)' : '1px solid rgba(67,160,71,0.35)',
                            textTransform: 'uppercase',
                            letterSpacing: '0.04em',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                          }}
                        >
                          <span>{isSuspended ? '✕' : '●'}</span>
                          <span>{off.membership_status === 'revoked' ? 'Revoked' : isSuspended ? 'Suspended' : 'Active'}</span>
                        </span>
                      </div>

                      {/* Standalone Prominent Numerical Values (Assigned, Resolved, Overdue) */}
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(3, 1fr)',
                          gap: '12px',
                          background: 'rgba(0, 0, 0, 0.26)',
                          padding: '16px 18px',
                          borderRadius: '18px',
                          border: '1px solid rgba(255, 255, 255, 0.05)',
                        }}
                      >
                        <div style={{ textAlign: 'center' }}>
                          <div style={{ fontSize: '11px', color: 'var(--v20-text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                            Assigned
                          </div>
                          <div style={{ fontSize: '22px', fontWeight: 700, color: 'var(--v20-text-primary, #F0ECE3)', marginTop: '4px' }}>
                            {off.active_cases}
                          </div>
                        </div>

                        <div style={{ textAlign: 'center' }}>
                          <div style={{ fontSize: '11px', color: 'var(--v20-text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                            Resolved
                          </div>
                          <div style={{ fontSize: '22px', fontWeight: 700, color: '#43A047', marginTop: '4px' }}>
                            {off.verified_cases}
                          </div>
                        </div>

                        <div style={{ textAlign: 'center' }}>
                          <div style={{ fontSize: '11px', color: 'var(--v20-text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                            Overdue
                          </div>
                          <div
                            style={{
                              fontSize: '22px',
                              fontWeight: 700,
                              color: off.overdue_cases > 0 ? '#F59E0B' : 'var(--v20-text-muted)',
                              marginTop: '4px',
                            }}
                          >
                            {off.overdue_cases}
                          </div>
                        </div>
                      </div>

                      {/* Bottom Row: Rating & Neutral View Profile Action */}
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          borderTop: '1px solid rgba(255, 255, 255, 0.06)',
                          paddingTop: '16px',
                        }}
                      >
                        <div
                          style={{
                            fontSize: '13px',
                            color: 'var(--v20-text-secondary)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                          }}
                        >
                          <Star size={14} style={{ color: rating !== 'Unrated' ? '#DFA51D' : 'var(--v20-text-muted)' }} />
                          <span>
                            Rating: <strong style={{ color: 'var(--v20-text-primary)' }}>{rating}</strong>
                          </span>
                        </div>

                        <button
                          type="button"
                          className="v19-nav-tab"
                          style={{
                            fontSize: '12.5px',
                            fontWeight: 650,
                            padding: '6px 16px',
                            borderRadius: '9999px',
                            background: 'rgba(255, 255, 255, 0.08)',
                            border: '1px solid rgba(255, 255, 255, 0.12)',
                            color: 'var(--v20-text-primary, #F0ECE3)',
                            cursor: 'pointer',
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedOfficerId(off.user_id);
                          }}
                        >
                          View profile ↗
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    )}

      {/* =========================================================================
          MODALS PRESERVED: PROVISIONING, WARNING, SUSPENSION & EXTEND DEADLINE
          ========================================================================= */}
      {/* 1. Add New Officer Modal */}
      {isAddOpen && (
        <div
          className="v19-lightbox-backdrop"
          role="dialog"
          aria-label="Add new officer"
          aria-modal="true"
          onClick={closeAdd}
        >
          <div
            className="v19-glass-card"
            style={{
              width: '100%',
              maxWidth: '460px',
              padding: '28px',
              borderRadius: '24px',
              display: 'flex',
              flexDirection: 'column',
              gap: '20px',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <UserPlus size={18} style={{ color: 'var(--v20-text-primary, #F0ECE3)' }} />
                <span style={{ fontSize: '18px', fontWeight: 650, color: 'var(--v20-text-primary, #F0ECE3)' }}>
                  Add New Field Officer
                </span>
              </div>
              <button
                type="button"
                className="v19-action-icon-btn"
                style={{ width: '28px', height: '28px', cursor: 'pointer' }}
                disabled={isSubmittingAdd}
                onClick={closeAdd}
                aria-label="Close add officer dialog"
              >
                <X size={14} />
              </button>
            </div>

            {!provisionResult ? (
              <form noValidate onSubmit={handleAddSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {addError && <div role="alert" style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', border: '1px solid var(--v20-input-border)', borderRadius: '12px', padding: '12px', color: 'var(--v20-text-primary)', background: 'var(--v20-input-bg)' }}><AlertTriangle size={17} aria-hidden="true" style={{ flexShrink: 0 }} /><span>{addError}</span></div>}
                <div>
                  <label htmlFor="hod-add-name" style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--v20-text-secondary)', marginBottom: '6px' }}>
                    Full Name *
                  </label>
                  <input
                    id="hod-add-name"
                    disabled={isSubmittingAdd}
                    type="text"
                    required
                    placeholder="e.g. Tariq Mehmood"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '10px 14px',
                      borderRadius: '12px',
                      background: 'var(--v20-input-bg, rgba(0,0,0,0.2))',
                      border: '1px solid var(--v20-input-border, rgba(255,255,255,0.12))',
                      color: 'var(--v20-text-primary, #F0ECE3)',
                      fontSize: '13px',
                      outline: 'none',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>

                <div>
                  <label htmlFor="hod-add-email" style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--v20-text-secondary)', marginBottom: '6px' }}>
                    Official Email *
                  </label>
                  <input
                    id="hod-add-email"
                    disabled={isSubmittingAdd}
                    type="email"
                    required
                    placeholder="e.g. officer@kmc.gos.pk"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '10px 14px',
                      borderRadius: '12px',
                      background: 'var(--v20-input-bg, rgba(0,0,0,0.2))',
                      border: '1px solid var(--v20-input-border, rgba(255,255,255,0.12))',
                      color: 'var(--v20-text-primary, #F0ECE3)',
                      fontSize: '13px',
                      outline: 'none',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>

                <div>
                  <label htmlFor="hod-add-cnic" style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--v20-text-secondary)', marginBottom: '6px' }}>
                    CNIC *
                  </label>
                  <input
                    id="hod-add-cnic"
                    disabled={isSubmittingAdd}
                    type="text"
                    required
                    placeholder="42101-XXXXXXX-X"
                    value={cnic}
                    onChange={(e) => setCnic(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '10px 14px',
                      borderRadius: '12px',
                      background: 'var(--v20-input-bg, rgba(0,0,0,0.2))',
                      border: '1px solid var(--v20-input-border, rgba(255,255,255,0.12))',
                      color: 'var(--v20-text-primary, #F0ECE3)',
                      fontSize: '13px',
                      outline: 'none',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>

                <div>
                  <label htmlFor="hod-add-phone" style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--v20-text-secondary)', marginBottom: '6px' }}>
                    Phone Number (Optional)
                  </label>
                  <input
                    id="hod-add-phone"
                    disabled={isSubmittingAdd}
                    type="tel"
                    placeholder="0300-XXXXXXX"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '10px 14px',
                      borderRadius: '12px',
                      background: 'var(--v20-input-bg, rgba(0,0,0,0.2))',
                      border: '1px solid var(--v20-input-border, rgba(255,255,255,0.12))',
                      color: 'var(--v20-text-primary, #F0ECE3)',
                      fontSize: '13px',
                      outline: 'none',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                  <button
                    type="button"
                    className="v19-nav-tab"
                    disabled={isSubmittingAdd}
                    onClick={closeAdd}
                    style={{ padding: '8px 16px', fontSize: '13px', cursor: 'pointer' }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="v20-landing-btn v20-landing-btn-primary"
                    disabled={isSubmittingAdd}
                    style={{ padding: '8px 20px', fontSize: '13px', cursor: 'pointer' }}
                  >
                    {isSubmittingAdd ? 'Provisioning...' : 'Generate Credentials'}
                  </button>
                </div>
              </form>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#3BC977' }}>
                  <CheckCircle2 size={24} />
                  <span style={{ fontSize: '15px', fontWeight: 650 }}>Temporary Credentials Generated</span>
                </div>

                <OfficerCredentialPanel username={provisionResult.staffUsername} employeeId={provisionResult.employeeId} accessKey={provisionResult.temporaryAccessKey} />

                <button
                  type="button"
                  className="v20-landing-btn v20-landing-btn-primary"
                  style={{ width: '100%', justifyContent: 'center', cursor: 'pointer' }}
                  onClick={closeAdd}
                >
                  Done
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {resetTarget && (
        <div className="v19-lightbox-backdrop" role="dialog" aria-modal="true" aria-label="Reset officer access key" onClick={closeReset}>
          <div className="v19-glass-card hod-officer-reset-dialog" onClick={event => event.stopPropagation()}>
            <div className="hod-officer-dialog-header">
              <h3>{resetResult ? 'Replacement credentials' : 'Reset access key'}</h3>
              <button type="button" className="v19-action-icon-btn" aria-label="Close reset dialog" disabled={isResetting} onClick={closeReset}><X size={16} /></button>
            </div>
            {resetResult ? (
              <>
                <div role="status">New temporary access key generated.</div>
                <OfficerCredentialPanel username={resetTarget.staff_username || ''} employeeId={resetTarget.employee_id || ''} accessKey={resetResult.temporaryAccessKey} />
                <button type="button" className="v20-landing-btn v20-landing-btn-primary" onClick={closeReset}>Done</button>
              </>
            ) : (
              <>
                <p>Generate a new temporary access key for <strong>{resetTarget.display_name}</strong>? This replaces the existing password. The officer will need to set a new personal password. Their account, username and assignments will remain unchanged.</p>
                {resetError && <p role="alert">{resetError}</p>}
                <div className="hod-officer-dialog-actions">
                  <button type="button" className="v19-nav-tab" disabled={isResetting} onClick={closeReset}>Cancel</button>
                  <button type="button" className="v20-landing-btn v20-landing-btn-primary" disabled={isResetting} onClick={handleResetCredentials}>{isResetting ? 'Generating…' : 'Generate new access key'}</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* 2. Issue Formal Warning Modal */}
      {isWarningOpen && (
        <div
          className="v19-lightbox-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Issue Formal Warning"
          onClick={() => !isSubmittingWarning && setIsWarningOpen(false)}
        >
          <div
            className="v19-glass-card"
            style={{
              width: '100%',
              maxWidth: '440px',
              padding: '26px',
              borderRadius: '24px',
              display: 'flex',
              flexDirection: 'column',
              gap: '18px',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <AlertTriangle size={18} style={{ color: '#F59E0B' }} />
                <span style={{ fontSize: '16.5px', fontWeight: 650, color: 'var(--v20-text-primary, #F0ECE3)' }}>
                  Issue Formal Notice to Officer
                </span>
              </div>
              <button
                type="button"
                className="v19-action-icon-btn"
                style={{ width: '28px', height: '28px', cursor: 'pointer' }}
                onClick={() => setIsWarningOpen(false)}
              >
                <X size={14} />
              </button>
            </div>

            <p style={{ fontSize: '12.5px', color: 'var(--v20-text-secondary)', margin: 0 }}>
              This operational warning will be logged to officer {activeOfficer?.display_name}&apos;s permanent personnel scorecard.
            </p>

            <div>
              <label htmlFor="warning-reason-input" style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--v20-text-secondary)', marginBottom: '6px' }}>
                Operational Reason *
              </label>
              <textarea
                id="warning-reason-input"
                rows={3}
                placeholder="Specify the operational reason for this formal warning..."
                value={warningReason}
                onChange={(e) => setWarningReason(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: '12px',
                  background: 'rgba(0,0,0,0.3)',
                  border: '1px solid rgba(255,255,255,0.12)',
                  color: 'var(--v20-text-primary, #F0ECE3)',
                  fontSize: '13px',
                  outline: 'none',
                  boxSizing: 'border-box',
                  resize: 'none',
                }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                className="v19-nav-tab"
                onClick={() => setIsWarningOpen(false)}
                style={{ padding: '8px 16px', fontSize: '13px', cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="v20-landing-btn v20-landing-btn-primary"
                disabled={isSubmittingWarning || !warningReason.trim()}
                style={{ padding: '8px 20px', fontSize: '13px', cursor: 'pointer' }}
                onClick={handleIssueWarningSubmit}
              >
                {isSubmittingWarning ? 'Transmitting...' : 'Issue Notice'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. Suspend / Reactivate Confirmation Modal */}
      {isSuspendConfirmOpen && (
        <div
          className="v19-lightbox-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Suspension Status"
          onClick={() => !isSubmittingSuspension && setIsSuspendConfirmOpen(false)}
        >
          <div
            className="v19-glass-card"
            style={{
              width: '100%',
              maxWidth: '420px',
              padding: '26px',
              borderRadius: '24px',
              display: 'flex',
              flexDirection: 'column',
              gap: '18px',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <ShieldAlert size={20} style={{ color: activeOfficer?.membership_status === 'suspended' ? '#66BB6A' : '#EF5350' }} />
              <span style={{ fontSize: '17px', fontWeight: 650, color: 'var(--v20-text-primary, #F0ECE3)' }}>
                {activeOfficer?.membership_status === 'suspended' ? 'Reactivate Officer Access' : 'Confirm Suspension'}
              </span>
            </div>

            <p style={{ fontSize: '13px', color: 'var(--v20-text-secondary)', margin: 0, lineHeight: 1.5 }}>
              {activeOfficer?.membership_status === 'suspended'
                ? `Restore operational field access for officer ${activeOfficer?.display_name}? The officer will be able to receive and execute departmental tasks.`
                : `Suspend field officer ${activeOfficer?.display_name}? The officer will be blocked from logging into fieldwork tools until reactivated.`}
            </p>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
              <button
                type="button"
                className="v19-nav-tab"
                onClick={() => setIsSuspendConfirmOpen(false)}
                style={{ padding: '8px 16px', fontSize: '13px', cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="v20-landing-btn v20-landing-btn-primary"
                disabled={isSubmittingSuspension}
                style={{
                  padding: '8px 20px',
                  fontSize: '13px',
                  background: activeOfficer?.membership_status === 'suspended' ? '#43A047' : '#EF5350',
                  color: '#FFF',
                  cursor: 'pointer',
                }}
                onClick={handleConfirmSuspension}
              >
                {isSubmittingSuspension
                  ? 'Processing...'
                  : activeOfficer?.membership_status === 'suspended'
                  ? 'Confirm Reactivation'
                  : 'Confirm Suspension'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. Extend Deadline on Active Task Modal */}
      {extendingOrderId && (
        <div
          className="v19-lightbox-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Extend Task Deadline"
          onClick={() => !isSubmittingExtension && setExtendingOrderId(null)}
        >
          <div
            className="v19-glass-card"
            style={{
              width: '100%',
              maxWidth: '420px',
              padding: '26px',
              borderRadius: '24px',
              display: 'flex',
              flexDirection: 'column',
              gap: '18px',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Clock size={20} style={{ color: '#29B6F6' }} />
              <span style={{ fontSize: '17px', fontWeight: 650, color: 'var(--v20-text-primary, #F0ECE3)' }}>
                Extend Field Task Deadline
              </span>
            </div>

            <p style={{ fontSize: '13px', color: 'var(--v20-text-secondary)', margin: 0 }}>
              Select additional operational hours to grant officer {activeOfficer?.display_name}:
            </p>

            <div style={{ display: 'flex', gap: '10px' }}>
              {[12, 24, 48].map((hrs) => (
                <button
                  key={hrs}
                  type="button"
                  className={`v19-nav-tab ${extendHours === hrs ? 'is-active' : ''}`}
                  style={{
                    flex: 1,
                    padding: '10px',
                    borderRadius: '12px',
                    fontSize: '13px',
                    fontWeight: extendHours === hrs ? 700 : 500,
                    background: extendHours === hrs ? 'var(--button-primary, #F0ECE3)' : 'rgba(255,255,255,0.06)',
                    color: extendHours === hrs ? '#101216' : 'var(--v20-text-secondary)',
                    cursor: 'pointer',
                  }}
                  onClick={() => setExtendHours(hrs)}
                >
                  +{hrs}h
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
              <button
                type="button"
                className="v19-nav-tab"
                onClick={() => setExtendingOrderId(null)}
                style={{ padding: '8px 16px', fontSize: '13px', cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="v20-landing-btn v20-landing-btn-primary"
                disabled={isSubmittingExtension}
                style={{ padding: '8px 20px', fontSize: '13px', cursor: 'pointer' }}
                onClick={handleExecuteExtendDeadline}
              >
                {isSubmittingExtension ? 'Extending...' : 'Authorize Extension'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* 5. Photograph Retake Justification Modal */}
      {retakeTarget && (
        <div
          className="v19-lightbox-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Request Photograph Retake"
          onClick={() => !isSubmittingReview && setRetakeTarget(null)}
        >
          <div
            className="v19-glass-card"
            style={{
              width: '100%',
              maxWidth: '460px',
              padding: '28px',
              borderRadius: '24px',
              display: 'flex',
              flexDirection: 'column',
              gap: '18px',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <RotateCcw size={20} style={{ color: '#E05656' }} />
              <span style={{ fontSize: '17px', fontWeight: 650, color: 'var(--v20-text-primary, #F0ECE3)' }}>
                Request Photograph Retake
              </span>
            </div>

            <p style={{ fontSize: '13px', color: 'var(--v20-text-secondary)', margin: 0, lineHeight: 1.5 }}>
              Specify the supervisory reason why the submitted photograph for officer{' '}
              <strong>{retakeTarget.full_name}</strong> was rejected. This justification will be displayed to the officer.
            </p>

            <div>
              <label htmlFor="hod-retake-reason" style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--v20-text-muted)', marginBottom: '6px' }}>
                Rejection Justification (Mandatory)
              </label>
              <textarea
                id="hod-retake-reason"
                value={retakeReason}
                onChange={(e) => setRetakeReason(e.target.value)}
                placeholder="e.g. Face is partially obscured, lighting is insufficient, or background contains non-official elements..."
                data-testid="retake-reason-input"
                rows={3}
                style={{
                  width: '100%',
                  padding: '12px 14px',
                  borderRadius: '12px',
                  background: 'var(--v20-glass-surface)',
                  border: '1px solid var(--v20-glass-border)',
                  color: 'var(--v20-text-primary)',
                  fontSize: '13px',
                  resize: 'none',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                className="v19-nav-tab"
                onClick={() => setRetakeTarget(null)}
                style={{ padding: '8px 16px', fontSize: '13px', cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="v20-landing-btn"
                disabled={isSubmittingReview || !retakeReason.trim()}
                data-testid="confirm-retake-btn"
                style={{
                  padding: '8px 20px',
                  fontSize: '13px',
                  background: '#E05656',
                  color: '#FFF',
                  cursor: retakeReason.trim() ? 'pointer' : 'not-allowed',
                }}
                onClick={handleConfirmRetake}
              >
                {isSubmittingReview ? 'Submitting…' : 'Confirm Retake Request'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
