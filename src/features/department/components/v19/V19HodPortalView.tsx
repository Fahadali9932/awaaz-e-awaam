import React, { useState, useEffect } from 'react';
import type { NavTabOption } from './StaffPortalLayout';
import { V20PortalLayout } from '../v20/V20PortalLayout';
import { V20LandingPage } from '../v20/V20LandingPage';
import { V20DashboardPage } from '../v20/V20DashboardPage';
import '../../v20-atmospheric.css';
import { HodComplaintsView } from './HodComplaintsView';
import { HodRoutingReview } from './HodRoutingReview';
import { HodRequests } from './HodRequests';
import { HodFalseComplaintReview } from './FalseComplaintReview';
import { supabase } from '../../../../lib/supabase';
import { HodVerificationView } from './HodVerificationView';
import { HodOfficersView } from './HodOfficersView';
import { generateOfficerEmployeeId } from '../../services/officerProvisioning';
import { HodProfileView } from './HodProfileView';
import { StaffNotificationsView, type StaffNotificationItem } from './StaffNotificationsView';
import { useDepartmentAuth } from '../../../../context/DepartmentAuthContext';
import { type HeadIndependentComplaintRow, caseOperationsService } from '../../../../services/CaseOperationsService';
import {
  fieldOperations,
  isLocalFieldDemo,
  type DepartmentOfficer,
  type DepartmentWorkOrder,
  type DepartmentProof,
} from '../../services/fieldOperations';
import { CheckCircle2 } from 'lucide-react';
import { useDeviceSupport, DesktopRequiredScreen } from '../../device';
import { useDepartmentAtmosphereEffect } from '../../hooks/useCivicTheme';

export interface V19HodPortalViewProps {
  departmentId: string;
  departmentCode: string;
  departmentName: string;
  username: string;
  themeMode: 'light' | 'dark';
  onToggleTheme: () => void;
  onSignOut: () => void;
  onOpenPasswordModal: () => void;
  initialTab?: string;
}

export const V19HodPortalView: React.FC<V19HodPortalViewProps> = ({
  departmentId,
  departmentCode,
  departmentName,
  username,
  themeMode,
  onToggleTheme,
  onSignOut,
  onOpenPasswordModal,
  initialTab = 'home',
}) => {
  const auth = useDepartmentAuth();
  const session = auth?.session;
  const effectiveStaffName = session?.displayName || username;
  const { isDesktop } = useDeviceSupport();

  useDepartmentAtmosphereEffect(departmentCode);

  const [activeTab, setActiveTab] = useState(initialTab === 'routing-review' ? 'complaints' : initialTab);
  const [reviewCount,setReviewCount]=useState<number>();
  const [flagCount,setFlagCount]=useState(0);
  const [complaints, setComplaints] = useState<HeadIndependentComplaintRow[]>([]);
  const [officers, setOfficers] = useState<DepartmentOfficer[]>([]);
  const [orders, setOrders] = useState<DepartmentWorkOrder[]>([]);
  const [proofs, setProofs] = useState<Record<string, DepartmentProof>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [dataUnavailable,setDataUnavailable]=useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [currentTime,setCurrentTime] = useState<number>(() => Date.now());
  useEffect(() => { const timer = setInterval(() => setCurrentTime(Date.now()), 30000); return () => clearInterval(timer); }, []);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [departmentNotifs, setDepartmentNotifs] = useState<any[]>([]);
  const [dismissedDerivedIds, setDismissedDerivedIds] = useState<Set<string>>(new Set());

  useEffect(()=>{setComplaints([]);setOfficers([]);setOrders([]);setProofs({});setDepartmentNotifs([]);setDataUnavailable(false);setIsLoading(true);},[departmentId]);
  useEffect(()=>{setReviewCount(undefined);if(isLocalFieldDemo()||!supabase)return;let active=true,running=false;const client=supabase;const load=async()=>{if(!active||running||document.visibilityState==='hidden')return;running=true;try{const {data,error}=await client.rpc('v52_hod_review_count',{p_department:departmentId});if(active&&!error&&typeof data==='number')setReviewCount(data);}catch{/* Keep last confirmed count */}finally{running=false;}};void load();const timer=setInterval(()=>void load(),3000);const focus=()=>void load();window.addEventListener('focus',focus);window.addEventListener('online',focus);document.addEventListener('visibilitychange',focus);return()=>{active=false;clearInterval(timer);window.removeEventListener('focus',focus);window.removeEventListener('online',focus);document.removeEventListener('visibilitychange',focus);};},[departmentId,reloadKey,session?.userId]);
  useEffect(()=>{setFlagCount(0);if(isLocalFieldDemo()||!supabase)return;const client=supabase;let active=true,running=false;const load=async()=>{if(!active||running||document.visibilityState==='hidden')return;running=true;try{const {data,error}=await client.rpc('v40_hod_false_flags',{p_department:departmentId});if(active&&!error&&Array.isArray(data))setFlagCount(data.filter(row=>row.status==='pending').length);}catch{/* Keep confirmed count */}finally{running=false;}};void load();const timer=setInterval(()=>void load(),3000);const focus=()=>void load();window.addEventListener('focus',focus);window.addEventListener('online',focus);document.addEventListener('visibilitychange',focus);return()=>{active=false;clearInterval(timer);window.removeEventListener('focus',focus);window.removeEventListener('online',focus);document.removeEventListener('visibilitychange',focus);};},[departmentId,reloadKey,session?.userId]);
  // Load operational data
  useEffect(() => {
    let active = true;
    let running = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      if (!active || running) return;
      if (timer !== undefined) clearTimeout(timer);
      // Pause expensive complaint/evidence reads when the tab is hidden. Existing
      // visibility/focus/online handlers resume the refresh when it is visible.
      if (!isLocalFieldDemo() && document.visibilityState === 'hidden') return;
      running = true;
      void Promise.all([
      fieldOperations.orders(departmentId).then(rows=>{if(active)setOrders(rows);return rows;}),
      fieldOperations.orderLinksMap(departmentId),
      fieldOperations.officersDirectory(departmentId),
      fieldOperations.fetchNotifications(departmentId),
    ])
      .then(async ([orderRows, linksMap, officerRows, notifRows]) => {
        if (!active) return;
        const names = new Map(officerRows.map((o: DepartmentOfficer) => [o.user_id, o.display_name]));
        const items = await caseOperationsService.listIndependentComplaintsForHead(departmentId as any, {
          period: 'all',
          includeResolved: true,
          orders: orderRows,
          orderLinksMap: linksMap,
          officerNames: names,
        });
        if (!active) return;

        setOfficers(officerRows);
        setComplaints(items);
        setDepartmentNotifs(notifRows);
        setDataUnavailable(false);setIsLoading(false);

        // Read authorized evidence; never substitute a stock photograph for real proof.
        const proofsMap: Record<string, DepartmentProof> = {};
        await Promise.all(orderRows.filter(order => order.status === 'pending_review').map(async order => {
          try {
            const proof = await fieldOperations.proofForReview(order.id);
            if (proof) proofsMap[order.id] = proof;
          } catch { /* Unavailable evidence remains unavailable, not a fabricated record. */ }
        }));
        if (!active) return;
        setProofs(proofsMap);
        setDataUnavailable(false);
        setIsLoading(false);
      })
      .catch((err) => {
        console.error('Failed to load V19 HOD data:', err);
        if (active) {setDataUnavailable(true);setIsLoading(false);}
      }).finally(() => {
        running = false;
        if (active && !isLocalFieldDemo()) timer = setTimeout(refresh, 3000);
      });
    };
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    refresh();
    if (!isLocalFieldDemo()) {
      window.addEventListener('focus', onVisible);
      window.addEventListener('online', onVisible);
      document.addEventListener('visibilitychange', onVisible);
    }
    return () => {
      active = false;
      if (timer !== undefined) clearTimeout(timer);
      window.removeEventListener('focus', onVisible);
      window.removeEventListener('online', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [departmentId, reloadKey,session?.userId]);

  // Derived counts for morphing tabs badges
  const unassignedCount = complaints.filter(
    (c) => !c.workOrderId && ['submitted','under_review','assigned','accepted','in_progress','partly_resolved'].includes(c.status)
  ).length;

  const verificationPendingCount = orders.filter(
    (o) => o.status === 'pending_review'
  ).length;

  const overdueOrders = orders.filter((o) => {
    if (['verified','rejected','pending_review'].includes(o.status)) return false;
    const dueTime = new Date(o.effective_deadline_at || o.due_at).getTime();
    return Number.isFinite(dueTime) && dueTime < currentTime;
  });

  const extensionRequests = orders.filter((o) => Boolean(o.extension_requested_due_at));

  // 6 Primary HOD Tabs for V20
  const hodTabs: NavTabOption[] = [
    { id: 'home', label: 'Home' },
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'complaints', label: 'Complaints', badge: unassignedCount+(reviewCount||0) },
    { id: 'verification', label: 'Verification', badge: verificationPendingCount+flagCount },
    { id: 'service-reports', label: 'Requests', badge:extensionRequests.length },
    { id: 'officers', label: 'Officers' },
    { id: 'profile', label: 'Profile' },
  ];

  // Actions
  const handleRejectComplaint = async (complaintId: string, reason: string) => {
    await fieldOperations.rejectDepartmentComplaint(complaintId, reason, departmentId);
    setToastMessage('Department rejection recorded.');
    setTimeout(() => setToastMessage(null), 4000);
    setReloadKey((k) => k + 1);
  };

  const handleAssignComplaint = async (
    complaintId: string,
    officerId: string,
    durationHours: number,
    instructions: string,
    attachToOrderId?: string,
    expectedCandidateOrderIds?: string[]
  ) => {
    const dueAt = new Date(Date.now() + durationHours * 3600000).toISOString();
    if (attachToOrderId) {
      await fieldOperations.attachReportToWorkOrder({
        orderId: attachToOrderId,
        complaintId,
        departmentId,
        idempotencyKey: crypto.randomUUID(),
      });
    } else {
      await fieldOperations.createWorkOrderWithAdvisory({
        departmentId,
        complaintId,
        officerId,
        instructions,
        dueAt,
        caseLabel: (complaints.find((c) => c.id === complaintId)?.heading || 'Municipal Task').slice(0, 80),
        expectedCandidateOrderIds,
        idempotencyKey: crypto.randomUUID(),
      });
    }
    setReloadKey((k) => k + 1);
  };

  const handleTransferComplaint = async (complaintId: string, target: string, reason: string) => {
    if (!supabase || isLocalFieldDemo()) throw new Error('Live transfer service unavailable.');
    const { data, error } = await supabase.rpc('v42_hod_transfer_complaint', { p_complaint: complaintId, p_source: departmentId, p_target: target, p_reason: reason });
    if (error || data?.success !== true) throw new Error('Transfer was not confirmed.');
    setComplaints(prev => prev.filter(c => c.id !== complaintId));
    setReloadKey(k => k + 1);
  };

  const handleApproveResolution = async (orderId: string, note = '') => {
    if (!isLocalFieldDemo() && !proofs[orderId]?.signed_url) throw new Error('Inspect the actual private evidence before approving.');
    const result = await fieldOperations.approveResolution(orderId, note);
    if (!result.success) throw new Error('The server did not confirm approval.');
    setOrders(current=>current.map(order=>order.id===orderId?{...order,status:'verified'}:order));
    setToastMessage(`Resolution for Order #${orderId.slice(0, 8)} approved and recorded.`);
    setTimeout(() => setToastMessage(null), 4000);
    setReloadKey((k) => k + 1);
  };

  const handleCloseComplaint = async (complaintId: string, reason: string) => {
    await fieldOperations.closeComplaint(departmentId, complaintId, reason);
    setComplaints(current=>current.map(c=>c.id===complaintId?{...c,status:'resolved'}:c));
    setToastMessage('Complaint finally resolved.');
    setTimeout(() => setToastMessage(null), 4000);
    setReloadKey(k=>k+1);
  };

  const handleReturnCorrection = async (orderId: string, reason: string, correctionHours: number) => {
    const result=await fieldOperations.returnCorrection(orderId, reason, correctionHours);
    if(!result.success)throw new Error('The server did not confirm the correction request.');
    setOrders(current=>current.map(order=>order.id===orderId?{...order,status:'returned',review_note:reason,effective_deadline_at:result.newDeadline}:order));
    setToastMessage(`Order #${orderId.slice(0, 8)} returned for correction (+${correctionHours}h).`);
    setTimeout(() => setToastMessage(null), 4000);
    setReloadKey((k) => k + 1);
  };

  const handleProvisionOfficer = async (data: {
    fullName: string;
    email: string;
    cnic: string;
    phoneNumber: string;
  }) => {
    const cleanEmp = generateOfficerEmployeeId();
    const res = await fieldOperations.provisionOfficer({
      departmentId,
      fullName: data.fullName,
      employeeId: cleanEmp,
      email: data.email,
      phone: data.phoneNumber,
    });

    // Save persistent officer profile details with masked CNIC and phone
    await fieldOperations.saveOfficerProfile(res.officerUserId, departmentId, {
      fullName: data.fullName,
      employeeId: cleanEmp,
      officialEmail: data.email,
      phone: data.phoneNumber,
      cnic: data.cnic,
    }).catch(() => null);

    setToastMessage(`Officer ${data.fullName} provisioned with temporary access.`);
    setTimeout(() => setToastMessage(null), 4000);
    setReloadKey((k) => k + 1);
    return res;
  };

  const handleResetOfficerCredentials = async (officerId: string) => {
    const result = await fieldOperations.resetOfficerCredentials({ departmentId, targetUserId: officerId });
    setReloadKey((k) => k + 1);
    return result;
  };

  const handleToggleSuspension = async (officerId: string, currentStatus: string, reason?: string) => {
    if (currentStatus === 'suspended') {
      await fieldOperations.reactivateOfficer({ departmentId, targetUserId: officerId });
      setToastMessage(`Officer ${officerId} restored to active operational status.`);
    } else {
      await fieldOperations.suspendOfficer({ departmentId, targetUserId: officerId, reason: reason || 'Administrative HOD suspension' });
      setToastMessage(`Officer ${officerId} suspended from field operations.`);
    }
    setTimeout(() => setToastMessage(null), 4000);
    setReloadKey((k) => k + 1);
  };

  const handleIssueWarning = async (officerId: string, reason: string, severity: 'advisory' | 'formal' | 'final' = 'formal') => {
    await fieldOperations.issueWarning(departmentId, officerId, reason, severity);
    setToastMessage(`Formal notice transmitted to officer ${officerId}: ${reason}`);
    setTimeout(() => setToastMessage(null), 4000);
    setReloadKey((k) => k + 1);
  };

  const handleDecideExtension = async (orderId: string, approve: boolean) => {
    await fieldOperations.decideExtension(orderId, approve);
    setReloadKey(k => k + 1);
  };

  const handleExtendDeadline = async (orderId: string, additionalHours: number) => {
    await fieldOperations.extendDeadline(orderId, additionalHours, 'Supervisory authorized extension');
    setToastMessage(`Order #${orderId.slice(0, 8)} deadline extended by ${additionalHours} hours.`);
    setTimeout(() => setToastMessage(null), 4000);
    setReloadKey((k) => k + 1);
  };

  const combinedNotifs: StaffNotificationItem[] = [
    ...departmentNotifs.map((n) => ({
      id: String(n.id),
      title: n.title,
      message: n.message,
      type: (n.notification_type === 'warning' ? 'warning' : 'general') as any,
      createdAt: n.created_at || new Date().toISOString(),
      read: Boolean(n.is_read) || dismissedDerivedIds.has(String(n.id)),
      linkUrl: n.link_url,
    })),
    ...overdueOrders.map((o) => ({
      id: `overdue-${o.id}`,
      title: 'Overdue Assignment Alert',
      message: `Work Order #${o.id.slice(0, 8)} (${o.case_label}) assigned to officer ${officers.find(x=>x.user_id===o.officer_id)?.display_name||'Assigned officer'} is overdue.`,
      type: 'overdue' as const,
      createdAt: o.effective_deadline_at || o.due_at,
      read: dismissedDerivedIds.has(`overdue-${o.id}`),
      orderId: o.id,
    })),
    ...extensionRequests.map((o) => ({
      id: `ext-${o.id}`,
      title: 'Time Extension Requested',
      message: `Officer ${officers.find(x=>x.user_id===o.officer_id)?.display_name||'Assigned officer'} requested deadline extension for #${o.id.slice(0, 8)} (${o.case_label}): ${o.extension_reason || 'Fieldwork delay'}.`,
      type: 'extension' as const,
      createdAt: o.extension_requested_due_at || new Date().toISOString(),
      read: dismissedDerivedIds.has(`ext-${o.id}`),
      orderId: o.id,
    })),
    ...(verificationPendingCount > 0
      ? [
          {
            id: 'verif-pending',
            title: 'Resolutions Pending Verification',
            message: `${verificationPendingCount} field order resolutions submitted with on-site GPS evidence await HOD supervisory inspection.`,
            type: 'verification' as const,
            createdAt: new Date().toISOString(),
            read: dismissedDerivedIds.has('verif-pending'),
          },
        ]
      : []),
  ];

  const unreadCount = combinedNotifs.filter((n) => !n.read).length;

  if (!isDesktop) {
    return (
      <DesktopRequiredScreen
        portalType="department"
        departmentCode={departmentCode}
        departmentName={departmentName}
        role="head"
        themeMode={themeMode}
        isAuthenticated={true}
        onSignOut={onSignOut}
      />
    );
  }

  return (
    <V20PortalLayout
      departmentCode={departmentCode}
      departmentName={departmentName}
      role="head"
      username={effectiveStaffName}
      tabs={hodTabs}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      onSignOut={onSignOut}
      themeMode={themeMode}
      onToggleTheme={onToggleTheme}
      unreadNotifications={unreadCount}
      onOpenNotifications={() => setActiveTab('notifications')}
    >
      {dataUnavailable&&<div role="alert" className="v19-glass-card" style={{padding:16,marginBottom:16}}>Could not refresh live records. The last loaded information may be outdated. <button type="button" onClick={()=>setReloadKey(k=>k+1)}>Retry</button></div>}
      {/* Centered Operational Feedback Modal Dialog (Zero Toasts) */}
      {toastMessage && (
        <div
          className="v19-lightbox-backdrop"
          role="status"
          aria-live="polite"
          onClick={() => setToastMessage(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(0, 0, 0, 0.65)',
            backdropFilter: 'blur(12px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          <div
            className="v19-glass-card"
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: '440px',
              width: '100%',
              padding: '28px 26px',
              borderRadius: '24px',
              background: 'var(--v20-glass-surface)',
              border: '1.5px solid var(--v20-glass-border)',
              boxShadow: '0 24px 64px rgba(0, 0, 0, 0.7)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
              gap: '14px',
            }}
          >
            <div
              style={{
                width: '52px',
                height: '52px',
                borderRadius: '50%',
                background: 'rgba(59, 201, 119, 0.15)',
                border: '1.5px solid rgba(59, 201, 119, 0.35)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--success, #3BC977)',
              }}
            >
              <CheckCircle2 size={28} />
            </div>
            <h4 style={{ fontSize: '18px', fontWeight: 650, margin: 0, color: 'var(--v20-text-primary)' }}>
              Operational Notice
            </h4>
            <p style={{ fontSize: '13.5px', color: 'var(--v20-text-secondary)', margin: 0, lineHeight: 1.5 }}>
              {toastMessage}
            </p>
            <button
              type="button"
              className="v20-landing-btn v20-landing-btn-primary"
              style={{ width: '100%', justifyContent: 'center', marginTop: '6px' }}
              onClick={() => setToastMessage(null)}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Tab Content */}
      {activeTab === 'home' && (
        <V20LandingPage
          departmentCode={departmentCode}
          departmentName={departmentName}
          role="head"
          staffName={effectiveStaffName}
          onNavigateToDashboard={() => setActiveTab('dashboard')}
          onNavigateToComplaints={() => setActiveTab('complaints')}
        />
      )}

      {activeTab === 'dashboard' && (
        <V20DashboardPage
          departmentCode={departmentCode}
          departmentName={departmentName}
          role="head"
          totalActiveCases={complaints.filter((c) => c.status !== 'resolved' && c.status !== 'rejected').length}
          totalSolvedCases={complaints.filter((c) => c.status === 'resolved').length}
          inProgressCount={complaints.filter((c) => c.status === 'in_progress').length}
          pendingCount={complaints.filter((c) => c.status === 'submitted' || c.status === 'under_review').length}
          verificationCount={verificationPendingCount+flagCount}
          records={complaints.map((c) => ({
            timestamp: c.submittedAt || new Date().toISOString(),
            status: c.status === 'resolved'
              ? 'solved'
              : c.status === 'in_progress'
              ? 'progress'
              : c.status === 'under_review' || c.workOrderStatus === 'pending_review'
              ? 'verification'
              : 'pending',
          }))}
          isLoading={isLoading}
        />
      )}

      {activeTab === 'complaints' && (
        <>
        <HodComplaintsView
          departmentId={departmentId}
          departmentCode={departmentCode}
          complaints={complaints}
          officers={officers}
          onRejectComplaint={handleRejectComplaint}
          onCloseComplaint={handleCloseComplaint}
          onAssignComplaint={handleAssignComplaint}
          onTransferComplaint={handleTransferComplaint}
          onFindCandidates={(_lat, _lng, _types, complaintId) => complaintId ? fieldOperations.findCandidateOrders(departmentId, complaintId) : Promise.resolve([])}
          routingReviewCount={reviewCount}
          routingReview={!isLocalFieldDemo() ? (searchQuery) => <HodRoutingReview key={departmentId} departmentId={departmentId} searchQuery={searchQuery} onCount={setReviewCount} onRouted={() => setReloadKey(k => k + 1)} /> : undefined}
          isLoading={isLoading}
        />
        </>
      )}

      {activeTab === 'service-reports' && <HodRequests departmentId={departmentId} orders={orders} officers={officers} onDecide={handleDecideExtension} onChanged={()=>setReloadKey(k=>k+1)}/>}
      {activeTab === 'verification' && (
        <>
        <HodVerificationView
          departmentId={departmentId}
          departmentCode={departmentCode}
          orders={orders}
          proofs={proofs}
          complaints={complaints}
          officerNames={Object.fromEntries(officers.map(o=>[o.user_id,o.display_name]))}
          flags={!isLocalFieldDemo() ? <HodFalseComplaintReview key={departmentId} departmentId={departmentId} onDecision={() => setReloadKey(k => k + 1)} /> : undefined}
          requireSignedEvidence={!isLocalFieldDemo()}
          onApproveResolution={handleApproveResolution}
          onReturnCorrection={handleReturnCorrection}
          isLoading={isLoading}
        />
        </>
      )}

      {activeTab === 'officers' && (
        <HodOfficersView
          departmentId={departmentId}
          departmentCode={departmentCode}
          officers={officers}
          orders={orders}
          complaints={complaints}
          onProvisionOfficer={handleProvisionOfficer}
          onResetCredentials={handleResetOfficerCredentials}
          onRosterChanged={()=>setReloadKey(k=>k+1)}
          onToggleSuspension={handleToggleSuspension}
          onIssueWarning={handleIssueWarning}
          onExtendDeadline={handleExtendDeadline}
          onDecideExtension={handleDecideExtension}
          isLoading={isLoading}
        />
      )}

      {activeTab === 'profile' && (
        <HodProfileView
          departmentCode={departmentCode}
          departmentName={departmentName}
          username={effectiveStaffName}
          onSignOut={onSignOut}
          onOpenPasswordModal={onOpenPasswordModal}
        />
      )}

      {/* Dedicated Full-Page Notifications View */}
      {activeTab === 'notifications' && (
        <StaffNotificationsView
          notifications={combinedNotifs}
          onMarkAsRead={async (id) => {
            setDismissedDerivedIds((prev) => new Set(prev).add(id));
            if (!id.startsWith('overdue-') && !id.startsWith('ext-') && id !== 'verif-pending') {
              await fieldOperations.markNotificationRead(id).catch(() => null);
              setDepartmentNotifs((prev) => prev.map((n) => (String(n.id) === id ? { ...n, is_read: true } : n)));
            }
          }}
          onMarkAllAsRead={async () => {
            const allIds = combinedNotifs.map((n) => n.id);
            setDismissedDerivedIds((prev) => {
              const next = new Set(prev);
              allIds.forEach((id) => next.add(id));
              return next;
            });
            setDepartmentNotifs((prev) => prev.map((n) => ({ ...n, is_read: true })));
            const realUnreadNotifs = departmentNotifs.filter((n) => !n.is_read);
            if (realUnreadNotifs.length > 0) {
              await Promise.all(
                realUnreadNotifs.map((n) => fieldOperations.markNotificationRead(n.id).catch(() => null))
              );
            }
          }}
          onNavigateToItem={(item) => {
            if (item.type === 'verification') {
              setActiveTab('verification');
            } else if (item.orderId || item.complaintId) {
              setActiveTab('complaints');
            }
          }}
        />
      )}
    </V20PortalLayout>
  );
};
