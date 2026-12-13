import React, { useState, useEffect, useMemo } from 'react';
import type { NavTabOption } from './StaffPortalLayout';
import { V20PortalLayout } from '../v20/V20PortalLayout';
import { V20LandingPage } from '../v20/V20LandingPage';
import { V20DashboardPage } from '../v20/V20DashboardPage';
import '../../v20-atmospheric.css';
import './complaint-operations.css';
import { OfficerComplaintsView } from './OfficerComplaintsView';
import { OfficerWorkView } from './OfficerWorkView';
import { OfficerPerformanceView } from './OfficerPerformanceView';
import { OfficerNotificationsView, type OfficerNotificationItem } from './OfficerNotificationsView';
import { OfficerProfileView } from './OfficerProfileView';
import { OfficerMobileGate } from './OfficerMobileGate';
import { useDepartmentAuth } from '../../../../context/DepartmentAuthContext';
import { useDeviceSupport, DesktopRequiredScreen, isPhoneBrowser } from '../../device';
import {
  canonicalizeDepartmentKey,
  getDepartmentAtmosphere,
  getDepartmentAtmosphereBackgroundVariables,
} from '../../services/departmentThemes';
import { useDepartmentAtmosphereEffect } from '../../hooks/useCivicTheme';
import { Sun, Moon, LogOut } from 'lucide-react';
import {
  fieldOperations,
  isLocalFieldDemo,
  type DepartmentWorkOrder,
  type DepartmentOfficer,
} from '../../services/fieldOperations';
import { type HeadIndependentComplaintRow, caseOperationsService } from '../../../../services/CaseOperationsService';
import {supabase} from '../../../../lib/supabase';
import {officerWorkQueue,type OfficerFlagState} from './work/officerWorkQueues';

export interface V19OfficerPortalViewProps {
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

export const V19OfficerPortalView: React.FC<V19OfficerPortalViewProps> = ({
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
  const deviceSupport = useDeviceSupport();
  const allowCompletion = isPhoneBrowser() && deviceSupport.isTouchOnly;
  const auth = useDepartmentAuth();
  const session = auth?.session;
  const sessionUserId = session?.userId;
  const [activeTab, setActiveTab] = useState(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024 && initialTab === 'home') {
      return 'work';
    }
    return !isLocalFieldDemo()&&initialTab==='complaints'?'work':initialTab;
  });
  const [orders, setOrders] = useState<DepartmentWorkOrder[]>([]);
  const [flags,setFlags]=useState<OfficerFlagState[]>([]);
  const [complaints, setComplaints] = useState<HeadIndependentComplaintRow[]>([]);
  const [warnings,setWarnings]=useState<Array<{id:string;reason:string;issuedAt:string}>|null>(null);
  const [officerProfile, setOfficerProfile] = useState<DepartmentOfficer | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [dataUnavailable,setDataUnavailable]=useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  // Notifications State
  const [notifications, setNotifications] = useState<OfficerNotificationItem[]>([]);

  useEffect(()=>{setOrders([]);setFlags([]);setComplaints([]);setOfficerProfile(null);setWarnings(null);setNotifications([]);setDataUnavailable(false);setIsLoading(true);},[departmentId,sessionUserId,username]);
  // Independent lightweight flag refresh: do not wait for photos, warnings or scorecards.
  useEffect(()=>{if(isLocalFieldDemo()||!supabase||!sessionUserId)return;const client=supabase;let active=true,running=false;const load=async()=>{if(!active||running||document.visibilityState==='hidden')return;running=true;try{const {data,error}=await client.rpc('v40_officer_flags');if(active&&!error&&Array.isArray(data))setFlags(data);}catch{/* Keep last confirmed flags on network failure. */}finally{running=false;}};void load();const timer=setInterval(()=>void load(),3000);const focus=()=>void load();window.addEventListener('focus',focus);window.addEventListener('online',focus);document.addEventListener('visibilitychange',focus);return()=>{active=false;clearInterval(timer);window.removeEventListener('focus',focus);window.removeEventListener('online',focus);document.removeEventListener('visibilitychange',focus);};},[departmentId,sessionUserId,reloadKey]);
  const handleFlagSubmitted=(orderId:string)=>{setFlags(previous=>[{orderId,status:'pending'},...previous]);setReloadKey(k=>k+1);};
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
      fieldOperations.orders(departmentId).then(rows=>{if(active&&!isLocalFieldDemo())setOrders(rows.filter(o=>!!sessionUserId&&o.officer_id===sessionUserId));return rows;}),
      (isLocalFieldDemo()?fieldOperations.officersDirectory(departmentId):fieldOperations.myOfficerScorecard(departmentId).then(row=>row?[row]:[])),
      fieldOperations.orderLinksMap(departmentId),
      fieldOperations.fetchNotifications(departmentId, isLocalFieldDemo() ? username : sessionUserId),
    ])
      .then(async ([orderRows, officerRows, linksMap, notifRows]) => {
        if (!active) return;

        const local = isLocalFieldDemo();
        const currentOfficer = local
          ? officerRows.find(o => o.staff_username === username || o.user_id === username) || officerRows[0] || null
          : officerRows.find(o => o.user_id === sessionUserId) || null;
        if(currentOfficer){
          try {const rows=await fieldOperations.fetchOfficerWarnings(departmentId,currentOfficer.user_id);if(active)setWarnings(rows.map(w=>({id:w.id,reason:w.reason,issuedAt:w.issued_at})));} catch {if(active)setWarnings(null);}
        }else setWarnings(null);
        if(!active)return;
        setOfficerProfile(currentOfficer);

        // In live mode only the authenticated user ID is authoritative.
        const officerOrders = local
          ? (currentOfficer ? orderRows.filter(o => o.officer_id === currentOfficer.user_id) : orderRows)
          : orderRows.filter(o => !!sessionUserId && o.officer_id === sessionUserId);
        setOrders(officerOrders);

        // Map live staff notifications
        if (Array.isArray(notifRows) && notifRows.length > 0) {
          const mapped: OfficerNotificationItem[] = notifRows.map((n) => ({
            id: n.id,
            title: n.title,
            message: n.message,
            type: (n.notification_type === 'general' ? 'assignment' : n.notification_type) as any,
            createdAt: n.created_at,
            read: n.is_read,
            orderId: n.link_url?.includes('order') ? n.link_url : undefined,
          }));
          setNotifications(mapped);
        } else if (isLocalFieldDemo()) {
          setNotifications([
            {
              id: 'notif-1',
              title: 'Municipal Task Assigned',
              message: 'New road hazard restoration assigned by Department Head. Review instructions and commence work.',
              type: 'assignment',
              createdAt: new Date(Date.now() - 3600000).toISOString(),
              read: false,
            },
            {
              id: 'notif-2',
              title: 'Location check',
              message: 'Capture the completed work at the site.',
              type: 'deadline',
              createdAt: new Date(Date.now() - 86400000).toISOString(),
              read: true,
            },
          ]);
        } else { setNotifications([]); }

        // Load complaints for detail reading
        const names = new Map(officerRows.map((o: DepartmentOfficer) => [o.user_id, o.display_name]));
        const complaintItems = await caseOperationsService.listIndependentComplaintsForHead(
          departmentId as any,
          {
            period: 'all',
            includeResolved: true,
            orders: orderRows,
            orderLinksMap: linksMap,
            officerNames: names,
          }
        );
        if (!active) return;
        setComplaints(complaintItems);
        setDataUnavailable(false);
        setIsLoading(false);
      })
      .catch((err) => {
        console.error('Failed to load Officer V19 data:', err);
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
  }, [departmentId, username, reloadKey, sessionUserId]);

  // Derived counts for tabs
  const assignedNotStartedCount = useMemo(() => {
    return orders.filter((o) => isLocalFieldDemo() ? o.status === 'assigned' && !o.started_at : ['assigned','in_progress','returned'].includes(o.status)).length;
  }, [orders]);

  const activeWorkCount = useMemo(() => {
    return orders.filter(
      (o) => officerWorkQueue(o,flags)==='active'
    ).length;
  }, [orders,flags]);

  const unreadNotifCount = useMemo(() => {
    return notifications.filter((n) => !n.read).length;
  }, [notifications]);

  // Officer Navigation Tabs
  const officerTabs: NavTabOption[] = [
    { id: 'home', label: 'Home' },
    { id: 'dashboard', label: 'Dashboard' },
    ...(isLocalFieldDemo()?[{ id: 'complaints', label: 'Assigned', badge: assignedNotStartedCount }]:[]),
    { id: 'work', label: 'Work', badge: activeWorkCount },
    { id: 'performance', label: 'Scorecard' },
    { id: 'notifications', label: 'Notices', badge: unreadNotifCount },
    { id: 'profile', label: 'Profile' },
  ];

  // Action: Start Working (sets started_at and transitions to in_progress with commencement deadline)
  const handleStartWork = async (orderId: string) => {
    await fieldOperations.startWorkOrder(orderId);
    setReloadKey((k) => k + 1);
    // Switch to active work console
    setActiveTab('work');
  };

  // Action: Submit Work Completion
  const handleSubmitCompletion = async (
    orderId: string,
    evidenceFile: File,
    gps: { latitude: number; longitude: number; accuracy: number; distanceM?: number; verificationId?: string }
  ) => {
    if (!isPhoneBrowser() || !window.matchMedia('(pointer: coarse) and (hover: none)').matches) throw new Error('Use your phone to submit completed work.');
    const storagePath = `proofs/${departmentCode}/${orderId}_${Date.now()}.jpg`;
    const res = await fieldOperations.submitWorkCompletion(
      orderId,
      storagePath,
      {
        latitude: gps.latitude,
        longitude: gps.longitude,
        accuracy: gps.accuracy,
        verificationId: gps.verificationId,
      },
      evidenceFile
    );

    setOrders(prev=>prev.map(o=>o.id===orderId?{...o,status:'pending_review'}:o));
    // Add notification
    setNotifications((prev) => [
      {
        id: `notif-${Date.now()}`,
        title: 'Work submitted',
        message: res.gpsVerified ? 'Location verified. Awaiting HOD review.' : 'Awaiting HOD review of work and location.',
        type: 'verification',
        createdAt: new Date().toISOString(),
        read: false,
        orderId,
      },
      ...prev,
    ]);

    setReloadKey((k) => k + 1);
  };

  // Action: Request More Time
  const handleRequestMoreTime = async (orderId: string, additionalHours: number, reason: string) => {
    const order = orders.find(o => o.id === orderId);
    if (!order) throw new Error('Assignment unavailable');
    const targetDue = new Date(Math.max(Date.now(), Date.parse(order.effective_deadline_at || order.due_at)) + additionalHours * 3600000).toISOString();
    await fieldOperations.requestExtension(orderId, targetDue, reason);

    setNotifications((prev) => [
      {
        id: `notif-${Date.now()}`,
        title: 'Deadline Extension Requested',
        message: `Requested +${additionalHours} hours for order #${orderId.slice(0, 8)}. Awaiting HOD decision.`,
        type: 'deadline',
        createdAt: new Date().toISOString(),
        read: false,
        orderId,
      },
      ...prev,
    ]);

    setReloadKey((k) => k + 1);
  };

  const effectiveStaffName = session?.displayName || officerProfile?.display_name || username;

  useDepartmentAtmosphereEffect(departmentCode);

  // Mobile / Tablet Viewport Boundary Enforcement
  if (!deviceSupport.isDesktop || allowCompletion) {
    const canonicalDept = canonicalizeDepartmentKey(departmentCode);

    if (activeTab === 'work') {
      return (
        <div
          className={`v20-mobile-officer-root ${themeMode === 'light' ? 'v20-light-mode' : ''}`}
          data-testid="v20-mobile-officer-work-root"
          data-dept={canonicalDept}
          data-theme={themeMode}
          style={{
            ...getDepartmentAtmosphereBackgroundVariables(getDepartmentAtmosphere(canonicalDept), themeMode),
            minHeight: '100vh',
            display: 'flex',
            flexDirection: 'column',
            backgroundColor: 'var(--v20-bg-base, #0D0A08)',
            color: 'var(--v20-text-primary, #F4EFE5)',
            fontFamily: 'var(--v20-font-body, "Inter", sans-serif)',
            position: 'relative',
          } as React.CSSProperties}
        >
          {/* Atmospheric background */}
          <div
            className="v20-atmospheric-background"
            aria-hidden="true"
            style={{ position: 'fixed', inset: 0, zIndex: 0, pointerEvents: 'none' }}
          />

          {/* Clean minimal mobile header */}
          <header
            className="v20-mobile-officer-header"
            style={{
              position: 'sticky',
              top: 0,
              zIndex: 100,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '12px 16px',
              backgroundColor: 'var(--v20-glass-surface)',
              backdropFilter: 'blur(16px)',
              WebkitBackdropFilter: 'blur(16px)',
              borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
            }}
          >
            <div>
              <div
                style={{
                  fontSize: '10.5px',
                  fontWeight: 700,
                  letterSpacing: '0.12em',
                  textTransform: 'uppercase',
                  color: 'var(--v20-accent, #E2A24D)',
                }}
              >
                AWAAZ-E-AWAM • {departmentCode.toUpperCase()}
              </div>
              <div
                style={{
                  fontSize: '14.5px',
                  fontWeight: 650,
                  color: 'var(--v20-text-primary, #F4EFE5)',
                  marginTop: '1px',
                }}
              >
                My work
                <span className="sr-only" style={{ position: 'absolute', width: 1, height: 1, padding: 0, margin: -1, overflow: 'hidden', clip: 'rect(0, 0, 0, 0)', whiteSpace: 'nowrap', border: 0 }}>
                  (Fieldwork Console)
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={themeMode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: 'rgba(255, 255, 255, 0.06)',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  color: 'var(--v20-text-primary, #F4EFE5)',
                  cursor: 'pointer',
                }}
              >
                {themeMode === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
              </button>

              <button
                type="button"
                onClick={onSignOut}
                aria-label="Sign out"
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: 'rgba(255, 255, 255, 0.06)',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  color: 'var(--v20-text-primary, #F4EFE5)',
                  cursor: 'pointer',
                }}
              >
                <LogOut size={17} />
              </button>
            </div>
          </header>

          {/* Focused mobile single-column fieldwork content */}
          <main style={{ position: 'relative', zIndex: 1, flex: 1, padding: '16px 12px' }}>
            {dataUnavailable&&<p role="alert">Live work records could not be refreshed. <button type="button" onClick={()=>setReloadKey(k=>k+1)}>Retry</button></p>}
            <OfficerWorkView
              departmentCode={departmentCode}
              orders={orders}
              complaints={complaints}
              allowCompletion={allowCompletion} onSubmitCompletion={handleSubmitCompletion}
              onRequestMoreTime={handleRequestMoreTime}
              onStartWork={isLocalFieldDemo() ? handleStartWork : undefined}
              flags={flags} onFlagSubmitted={handleFlagSubmitted}
              isLoading={isLoading}
            />
          </main>
        </div>
      );
    }

    return (
      <DesktopRequiredScreen
        portalType="department"
        departmentCode={departmentCode}
        departmentName={departmentName}
        role="officer"
        themeMode={themeMode}
        isAuthenticated={true}
        onSignOut={onSignOut}
        onNavigateToWork={() => setActiveTab('work')}
      />
    );
  }

  return (
    <V20PortalLayout
      departmentCode={departmentCode}
      departmentName={departmentName}
      role="officer"
      username={effectiveStaffName}
      themeMode={themeMode}
      tabs={officerTabs}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      onToggleTheme={onToggleTheme}
      onSignOut={onSignOut}
      unreadNotifications={unreadNotifCount}
      onOpenNotifications={() => setActiveTab('notifications')}
    >
      {dataUnavailable&&<div role="alert" className="v19-glass-card" style={{padding:16,marginBottom:16}}>Could not refresh live records. The last loaded information may be outdated. <button type="button" onClick={()=>setReloadKey(k=>k+1)}>Retry</button></div>}
      <OfficerMobileGate activeTab={activeTab} onNavigateToWork={() => setActiveTab('work')}>
        {activeTab === 'home' && (
          <V20LandingPage
            departmentCode={departmentCode}
            departmentName={departmentName}
            role="officer"
            staffName={effectiveStaffName}
            onNavigateToDashboard={() => setActiveTab('dashboard')}
            onNavigateToComplaints={() => setActiveTab('complaints')}
          />
        )}

        {activeTab === 'dashboard' && (
          <V20DashboardPage
            departmentCode={departmentCode}
            departmentName={departmentName}
            role="officer"
            totalActiveCases={orders.filter((o) => !['verified','rejected'].includes(o.status)).length}
            totalSolvedCases={orders.filter((o) => o.status === 'verified').length}
            inProgressCount={orders.filter((o) => o.status === 'in_progress').length}
            pendingCount={orders.filter((o) => o.status === 'assigned' && !o.started_at).length}
            verificationCount={orders.filter((o) => o.status === 'pending_review').length}
            records={orders.map((o) => ({
              timestamp: o.assigned_at || new Date().toISOString(),
              status: o.status === 'verified'
                ? 'solved'
                : o.status === 'in_progress'
                ? 'progress'
                : o.status === 'pending_review'
                ? 'verification'
                : 'pending',
            }))}
            isLoading={isLoading}
          />
        )}

        {activeTab === 'complaints' && (isLocalFieldDemo() ? (
          <OfficerComplaintsView
            departmentCode={departmentCode}
            orders={orders}
            complaints={complaints}
            onStartWork={handleStartWork}
            isLoading={isLoading}
          />
        ) : <OfficerWorkView departmentCode={departmentCode} orders={orders} complaints={complaints} allowCompletion={allowCompletion} onSubmitCompletion={handleSubmitCompletion} onRequestMoreTime={handleRequestMoreTime} flags={flags} onFlagSubmitted={handleFlagSubmitted} isLoading={isLoading} />)}

        {activeTab === 'work' && (
          <OfficerWorkView
            departmentCode={departmentCode}
            orders={orders}
            complaints={complaints}
            allowCompletion={allowCompletion} onSubmitCompletion={handleSubmitCompletion}
            onRequestMoreTime={handleRequestMoreTime}
            onStartWork={isLocalFieldDemo() ? handleStartWork : undefined}
            flags={flags} onFlagSubmitted={handleFlagSubmitted}
            isLoading={isLoading}
          />
        )}

        {activeTab === 'performance' && (
          <OfficerPerformanceView
            departmentCode={departmentCode}
            departmentName={departmentName}
            officer={officerProfile}
            orders={orders}
            warnings={warnings??undefined}
            warningsUnavailable={warnings===null&&!isLocalFieldDemo()}
          />
        )}

        {activeTab === 'notifications' && (
          <OfficerNotificationsView
            notifications={notifications}
            onMarkAsRead={async (id) => {
              try{await fieldOperations.markNotificationRead(id);setNotifications(prev=>prev.map(n=>n.id===id?{...n,read:true}:n));}catch{setDataUnavailable(true);}
            }}
            onMarkAllAsRead={async () => {
              const unreadNotifs=notifications.filter(n=>!n.read);
              try{await Promise.all(unreadNotifs.map(n=>fieldOperations.markNotificationRead(n.id)));setNotifications(prev=>prev.map(n=>({...n,read:true})));}catch{setDataUnavailable(true);setReloadKey(k=>k+1);}
            }}
            onNavigateToOrder={(_orderId) => {
              setActiveTab('work');
            }}
          />
        )}

        {activeTab === 'profile' && (
          <OfficerProfileView
            departmentCode={departmentCode}
            departmentName={departmentName}
            officerName={effectiveStaffName}
            employeeId={officerProfile?.employee_id || undefined}
            staffUsername={username}
            onSignOut={onSignOut}
            onOpenPasswordModal={onOpenPasswordModal}
          />
        )}
      </OfficerMobileGate>
    </V20PortalLayout>
  );
};
