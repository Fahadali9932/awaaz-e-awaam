import './complaint-operations.css';
import React, { useState, useMemo, useRef, useEffect } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ParallaxComplaintList, type ParallaxComplaintItem } from './ParallaxComplaintList';
import { ImageLightbox } from './ImageLightbox';
import { KARACHI_DEPARTMENTS } from '../../../../mocks/complaints';
import { type HeadIndependentComplaintRow } from '../../../../services/CaseOperationsService';
import { officerRating, type DepartmentOfficer, type CandidateWorkOrderMatch } from '../../services/fieldOperations';
import { MapPin, CheckCircle2, X, Search, ArrowLeft, Send, Clock } from 'lucide-react';

/** Flat read-only GPS map inside an authenticated detail panel using OpenStreetMap free tiles. */
const AuthorizedComplaintMap: React.FC<{ latitude: number; longitude: number; label: string }> = ({
  latitude,
  longitude,
  label,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }
    const instance = L.map(containerRef.current, {
      scrollWheelZoom: false,
      zoomControl: true,
      zoomAnimation: false,
      fadeAnimation: false,
    }).setView([latitude, longitude], 16);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(instance);
    L.circleMarker([latitude, longitude], {
      radius: 8,
      color: '#FFFFFF',
      weight: 2,
      fillColor: '#007AFF',
      fillOpacity: 0.92,
    })
      .addTo(instance)
      .bindPopup(label);
    mapRef.current = instance;
    const t = window.setTimeout(() => instance.invalidateSize(), 60);
    return () => {
      window.clearTimeout(t);
      try {
        instance.remove();
      } catch {
        // Ignore teardown race
      }
      mapRef.current = null;
    };
  }, [latitude, longitude, label]);

  return (
    <div
      ref={containerRef}
      style={{ width: '100%', height: '100%', minHeight: '200px', borderRadius: '12px' }}
      aria-label={`Submitted GPS map at ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`}
    />
  );
};

export interface HodComplaintsViewProps {
  departmentId?: string;
  departmentCode: string;
  complaints: HeadIndependentComplaintRow[];
  officers: DepartmentOfficer[];
  onRejectComplaint: (complaintId: string, reason: string) => Promise<void>;
  onCloseComplaint?: (complaintId: string, reason: string) => Promise<void>;
  onAssignComplaint: (
    complaintId: string,
    officerId: string,
    durationHours: number,
    instructions: string,
    attachToOrderId?: string,
    expectedCandidateOrderIds?: string[]
  ) => Promise<void>;
  onTransferComplaint?: (complaintId: string, target: string, reason: string) => Promise<void>;
  onFindCandidates?: (lat: number | null, lng: number | null, issueTypes: string[], complaintId?: string) => Promise<CandidateWorkOrderMatch[]>;
  isLoading?: boolean;
  routingReview?: React.ReactNode | ((searchQuery:string)=>React.ReactNode);
  routingReviewCount?: number;
  initialComplaintId?: string;
  onBackToOfficer?: () => void;
}

/**
 * V20 HOD Complaints & Assignment Flow
 * Architecture:
 * - Deterministic priority-first sorting (Critical/Urgent > High > Normal/Medium > Routine).
 * - Full-width hardware-accelerated ParallaxComplaintList.
 * - Dedicated Reading Detail View.
 * - Dedicated Full-Width Assignment Destination View (viewMode === 'assign'):
 *   1. Clean return navigation back to complaint details.
 *   2. Complaint summary header & reference.
 *   3. 30m duplicate incident advisory for single-click order consolidation.
 *   4. Rich officer roster grid with workload, rating badges, resolved cases, and clear selection cards.
 *   5. Duration picker pills (24h, 48h, 72h, 5d, 7d).
 *   6. Operational instructions input.
 *   7. Direct dispatch confirmation.
 */
export const HodComplaintsView: React.FC<HodComplaintsViewProps> = ({
  departmentId,
  departmentCode,
  complaints,
  officers,
  onRejectComplaint,
  onCloseComplaint,
  onAssignComplaint,
  onTransferComplaint,
  onFindCandidates,
  isLoading = false,
  routingReview,
  routingReviewCount,
  initialComplaintId,
  onBackToOfficer,
}) => {
  const [selectedComplaintId, setSelectedComplaintId] = useState<string | null>(initialComplaintId ?? null);
  const [searchQuery, setSearchQuery] = useState('');
  const [areaFilter, setAreaFilter] = useState('all');
  const [complaintTab,setComplaintTab]=useState<'new'|'active'|'closed'>('new');
  const [lightboxImg, setLightboxImg] = useState<string | null>(null);

  // Rejection Modal State
  const [isRejectOpen, setIsRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [isSubmittingReject, setIsSubmittingReject] = useState(false);
  const [rejectError,setRejectError]=useState('');
  const [closureOpen,setClosureOpen]=useState(false);
  const [closureReason,setClosureReason]=useState('');
  const [closureError,setClosureError]=useState('');
  const [closureBusy,setClosureBusy]=useState(false);
  const closureInFlight=useRef(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferTarget, setTransferTarget] = useState('');
  const [transferReason, setTransferReason] = useState('');
  const [transferError, setTransferError] = useState('');
  const [transferNotice, setTransferNotice] = useState(false);
  const [transferBusy, setTransferBusy] = useState(false);
  const transferInFlight = useRef(false);

  // Dedicated Assignment View State
  const [isAssignOpen, setIsAssignOpen] = useState(false);
  const [selectedOfficerId, setSelectedOfficerId] = useState('');
  const [durationHours, setDurationHours] = useState(72);
  const [instructions, setInstructions] = useState('');
  const [isSubmittingAssign, setIsSubmittingAssign] = useState(false);
  const assignmentInFlight = useRef(false);
  const [assignmentSnapshot, setAssignmentSnapshot] = useState<HeadIndependentComplaintRow | null>(null);
  const [assignmentError, setAssignmentError] = useState<string | null>(null);
  const eligibleOfficers = officers.filter((o) => (!o.membership_status || o.membership_status === 'active') && o.staff_role !== 'head');
  const candidateRequest=useRef(0);
  const [candidateState,setCandidateState]=useState<'ready'|'loading'|'error'>('ready');
  const [candidateMatches, setCandidateMatches] = useState<CandidateWorkOrderMatch[]>([]);
  const [selectedAttachOrderId, setSelectedAttachOrderId] = useState<string | undefined>(undefined);
  const [isAssignSuccessOpen, setIsAssignSuccessOpen] = useState(false);
  const [assignedDetails, setAssignedDetails] = useState<{
    officerName: string;
    refNum: string;
    deadlineHours: number;
  } | null>(null);

  const groups=useMemo(()=>{
    const closed=complaints.filter(c=>['resolved','rejected'].includes(c.status)||c.departmentScopeStatus==='rejected');
    const remaining=complaints.filter(c=>!closed.some(x=>x.id===c.id));
    return {new:remaining.filter(c=>!c.workOrderId),active:remaining.filter(c=>!!c.workOrderId),closed};
  },[complaints]);
  const unassignedComplaints=groups[complaintTab];

  // Distinct areas
  const areas = useMemo(() => {
    const set = new Set<string>();
    unassignedComplaints.forEach((c) => {
      if (c.locality) set.add(c.locality);
    });
    return Array.from(set).sort();
  }, [unassignedComplaints]);

  // Priority-first deterministic sorting and query filtering
  const filteredItems = useMemo(() => {
    const priorityWeight: Record<string, number> = {
      critical: 4,
      urgent: 4,
      high: 3,
      normal: 2,
      medium: 2,
      routine: 1,
    };

    return unassignedComplaints
      .filter((c) => {
        if (areaFilter !== 'all' && c.locality !== areaFilter) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          return (
            c.referenceNumber.toLowerCase().includes(q) ||
            c.heading.toLowerCase().includes(q) ||
            (c.publicPlace && c.publicPlace.toLowerCase().includes(q))
          );
        }
        return true;
      })
      .sort((a, b) => {
        const weightA = priorityWeight[a.priority.toLowerCase()] || 1;
        const weightB = priorityWeight[b.priority.toLowerCase()] || 1;
        if (weightB !== weightA) return weightB - weightA;
        return new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime();
      });
  }, [unassignedComplaints, areaFilter, searchQuery]);

  // Convert to parallax list items
  const parallaxItems: ParallaxComplaintItem[] = useMemo(() => {
    return filteredItems.map((c) => ({
      id: c.id,
      referenceNumber: c.referenceNumber,
      heading: c.heading,
      publicLocation: `${c.publicPlace || 'Location unspecified'}${c.locality ? `, ${c.locality}` : ''}`,
      priority: c.priority.toLowerCase() as any,
      status: c.status==='under_review'?'Needs review':c.status==='resolved'?'Resolved':c.status==='rejected'?'Closed':c.departmentScopeStatus==='rejected'?'Department scope closed':c.workOrderStatus==='verified'?'Work verified · closure pending':c.workOrderStatus==='pending_review'?'Awaiting verification':c.workOrderStatus==='returned'?'Returned for correction':c.workOrderId?'Assigned to officer':'Unassigned',
      submittedAt: new Date(c.submittedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
    }));
  }, [filteredItems]);

  const activeComplaint = useMemo(() => {
    return complaints.find((c) => c.id === selectedComplaintId) || (assignmentSnapshot?.id === selectedComplaintId ? assignmentSnapshot : null);
  }, [complaints, selectedComplaintId, assignmentSnapshot]);

  const refreshCandidates=async(complaint:HeadIndependentComplaintRow)=>{
    const request=++candidateRequest.current;
    setCandidateState(onFindCandidates?'loading':'ready');
    setCandidateMatches([]);setSelectedAttachOrderId(undefined);
    if(!onFindCandidates)return;
    try{const matches=await onFindCandidates(complaint.latitude??null,complaint.longitude??null,complaint.issueTypes||[],complaint.id);if(request===candidateRequest.current){setCandidateMatches(matches);setCandidateState('ready');}}
    catch{if(request===candidateRequest.current)setCandidateState('error');}
  };
  // Handle opening dedicated assignment destination view
  const handleOpenAssign = async () => {
    if (!activeComplaint || activeComplaint.workOrderId || assignmentInFlight.current) return;
    if (!eligibleOfficers.length) {
      setAssignmentError(isLoading ? 'The officer directory is still loading. Please try again.' : 'No field officers are available. Please check the officer directory before assigning this complaint.');
      return;
    }
    setAssignmentSnapshot(activeComplaint);
    setSelectedOfficerId('');
    setInstructions('');
    setDurationHours(72);
    setIsAssignOpen(true);
    setCandidateMatches([]);
    setSelectedAttachOrderId(undefined);

    // The server checks its stored pin, even if the browser has not loaded it.
    await refreshCandidates(activeComplaint);
  };

  const handleTransfer = async () => {
    if (!activeComplaint || !onTransferComplaint || !transferTarget || transferReason.trim().length < 5 || transferInFlight.current) return;
    transferInFlight.current = true; setTransferBusy(true); setTransferError('');
    try {
      await onTransferComplaint(activeComplaint.id, transferTarget, transferReason.trim());
      setTransferOpen(false); setSelectedComplaintId(null); setTransferNotice(true);
    } catch { setTransferError('Transfer not confirmed. Check the destination, pending flags and evidence review status.'); }
    finally { transferInFlight.current = false; setTransferBusy(false); }
  };

  const handleConfirmReject = async () => {
    if (!activeComplaint || isSubmittingReject || rejectReason.trim().length < 5) return;
    setRejectError('');
    setIsSubmittingReject(true);
    try {
      await onRejectComplaint(activeComplaint.id, rejectReason.trim());
      setIsRejectOpen(false);
      setRejectReason('');
      setSelectedComplaintId(null);
    } catch(error) {setRejectError(error instanceof Error?error.message:'Rejection was not confirmed.');} finally {
      setIsSubmittingReject(false);
    }
  };

  const handleClose = async () => {
    if(!activeComplaint||!onCloseComplaint||closureInFlight.current)return;
    closureInFlight.current=true;setClosureBusy(true);setClosureError('');
    try{await onCloseComplaint(activeComplaint.id,closureReason);setClosureOpen(false);setSelectedComplaintId(null);setComplaintTab('closed');}
    catch(error){setClosureError(error instanceof Error?error.message:'Closure was not confirmed.');}
    finally{closureInFlight.current=false;setClosureBusy(false);}
  };

  const areaMatch=(off:DepartmentOfficer)=>{
    const clean=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
    const area=clean(off.service_area||'');
    if(!area)return false;
    return [activeComplaint?.locality,activeComplaint?.district].some(v=>!!v&&clean(v)!=='not identified'&&clean(v)===area);
  };
  const orderedOfficers=[...eligibleOfficers].sort((a,b)=>Number(areaMatch(b))-Number(areaMatch(a)));
  const handleConfirmAssign = async () => {
    if (!activeComplaint || assignmentInFlight.current || candidateState!=='ready') return;
    if (!eligibleOfficers.some((o) => o.user_id === selectedOfficerId)) {
      setAssignmentError('Please select an available field officer.');
      return;
    }
    if (!selectedAttachOrderId && instructions.trim().length > 0 && instructions.trim().length < 8) {
      setAssignmentError('Enter at least 8 characters for custom instructions, or leave the field blank to use the standard instruction.');
      return;
    }
    if (!selectedAttachOrderId && (!Number.isInteger(durationHours) || durationHours < 1 || durationHours > 720)) { setAssignmentError('Choose a resolution duration between 1 and 720 hours.'); return; }
    assignmentInFlight.current = true;
    setAssignmentSnapshot(activeComplaint);
    setIsSubmittingAssign(true);
    try {
      await onAssignComplaint(
        activeComplaint.id,
        selectedOfficerId,
        durationHours,
        instructions.trim() || 'Inspect the reported issue and take appropriate action.',
        selectedAttachOrderId,
        candidateMatches.map(match => match.order_id)
      );
      const officer = officers.find((o) => o.user_id === selectedOfficerId);
      setAssignedDetails({
        officerName: officer?.display_name || 'Assigned Officer',
        refNum: activeComplaint.referenceNumber,
        deadlineHours: selectedAttachOrderId ? 0 : durationHours,
      });
      setIsAssignOpen(false);
      setSelectedComplaintId(null);
      setAssignmentSnapshot(null);
      setIsAssignSuccessOpen(true);
    } catch (err) {
      console.error('Assignment failed:', err);
      const detail = err instanceof Error ? err.message : '';
      if(/STALE_CANDIDATES/i.test(detail)){await refreshCandidates(activeComplaint);setAssignmentError('Nearby work changed. Please review the updated choices and confirm again.');return;}
      setAssignmentError(/STALE_CANDIDATES/i.test(detail) ? 'A matching nearby work order exists. Return to complaint details and reopen assignment to review it.' : /ALREADY_LINKED|already assigned/i.test(detail) ? 'This complaint has already been assigned. Return to the complaint list to see its current status.' : /authorization required|restricted to department head/i.test(detail) ? 'Your department-head session needs verification. Sign in again and retry.' : /inactive|suspended|revoked/i.test(detail) ? 'This officer is no longer active in this department. Choose another officer.' : /Invalid work order parameters/i.test(detail) ? 'Check the resolution duration and supervisor instructions.' : 'Assignment was not confirmed. Check the complaint status before retrying.');
    } finally {
      assignmentInFlight.current = false;
      setIsSubmittingAssign(false);
    }
  };

  if (onBackToOfficer && !activeComplaint) return <section className="v19-glass-card complaint-detail-shell"><button type="button" className="complaint-ops-secondary" onClick={onBackToOfficer}><ArrowLeft size={16}/> Back to officer</button><p role="status">{isLoading ? 'Loading complaint…' : 'This complaint is no longer available in your department.'}</p></section>;
  return (
    <div data-testid="v19-hod-complaints" className="staff-complaint-workspace" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Lightbox for citizen photo */}
      <ImageLightbox
        imageUrl={lightboxImg}
        caption="Citizen-submitted complaint evidence"
        onClose={() => setLightboxImg(null)}
        watermarkText={`${departmentCode} · HOD INSPECTION`}
      />

      {/* Top Filter & Search Bar - only shown when not inside detail/assign view */}
      {!activeComplaint && (
        <div className="staff-complaint-toolbar" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '14px' }}>
          <div>
            <h2 style={{ fontSize: '24px', fontWeight: 600, letterSpacing: '-0.02em', margin: 0, color: 'var(--v20-text-primary)' }}>
              Incoming Complaints
            </h2>
            <p style={{ fontSize: '13px', color: 'var(--v20-text-muted)', margin: '4px 0 0' }}>
              Review new complaints, manage ongoing work and view closed cases.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', flex: '1 1 auto', justifyContent: 'flex-end' }}>
            {/* Responsive Search Box */}
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center', minWidth: '180px', maxWidth: '320px', flex: '1 1 200px' }}>
              <Search size={14} style={{ position: 'absolute', left: '12px', color: 'var(--v20-text-muted)', pointerEvents: 'none' }} />
              <input
                type="text"
                aria-label="Search complaints" placeholder="Search reference, title..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 14px 8px 32px',
                  borderRadius: '9999px',
                  background: 'var(--v20-glass-surface)',
                  border: '1px solid var(--v20-glass-border)',
                  color: 'var(--v20-text-primary)',
                  fontSize: '13px',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  style={{ position: 'absolute', right: '10px', background: 'transparent', border: 'none', color: 'var(--v20-text-muted)', cursor: 'pointer', padding: '2px' }}
                >
                  <X size={12} />
                </button>
              )}
            </div>

            {/* Area Filter */}
            {areas.length > 0 && (
              <select
                aria-label="Filter by area" value={areaFilter}
                onChange={(e) => setAreaFilter(e.target.value)}
                style={{
                  padding: '8px 14px',
                  borderRadius: '9999px',
                  background: 'var(--v20-glass-surface)',
                  border: '1px solid var(--v20-glass-border)',
                  color: 'var(--v20-text-primary)',
                  fontSize: '13px',
                  outline: 'none',
                  cursor: 'pointer',
                }}
              >
                <option value="all">All Areas ({unassignedComplaints.length})</option>
                {areas.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
      )}

      {!activeComplaint&&<nav className="officer-profile-tabs" aria-label="Complaint groups">{(['new','active','closed'] as const).map(tab=><button type="button" key={tab} aria-pressed={complaintTab===tab} onClick={()=>{setComplaintTab(tab);setAreaFilter('all');}}>{tab==='new'?'New':tab==='active'?'Active':'Closed'} <span>{groups[tab].length+(tab==='new'?(routingReviewCount||0):0)}</span></button>)}</nav>}
      {!activeComplaint && complaintTab==='new' && routingReview && (typeof routingReview==='function'?routingReview(searchQuery):routingReview)}
      {/* Main Content Area: Dedicated Assign View vs Reading Detail View vs Parallax List */}
      {activeComplaint ? (
        isAssignOpen ? (
          /* Dedicated Full-Width Assignment Destination View */
          <div
            className="v19-glass-card v20-assignment-view complaint-assignment-panel"
            role="dialog"
            aria-label="Assign complaint to officer"
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '24px',
              padding: '36px 40px',
              boxSizing: 'border-box',
            }}
          >
            {/* Top Navigation & Context Bar */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                borderBottom: '1px solid var(--v20-glass-border)',
                paddingBottom: '16px',
                flexWrap: 'wrap',
                gap: '12px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <button
                  type="button"
                  className="v19-nav-tab"
                  disabled={isSubmittingAssign}
                onClick={() => { candidateRequest.current++;setIsAssignOpen(false); setAssignmentSnapshot(null); }}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}
                >
                  <ArrowLeft size={15} />
                  <span>Back to complaint</span>
                </button>
                <span className="v20-ref-num" style={{ fontSize: '13.5px' }}>
                  WORK ORDER · #{activeComplaint.referenceNumber}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span
                  className={`v19-priority-square ${activeComplaint.priority.toLowerCase()}`}
                  style={{ width: 'auto', height: 'auto', padding: '4px 10px', borderRadius: '6px', fontSize: '11px' }}
                >
                  {activeComplaint.priority.toUpperCase()} PRIORITY
                </span>

              </div>
            </div>

            <h2 className="complaint-assignment-heading">Assign field officer</h2>
            {/* Complaint Summary Strip */}
            <div className="complaint-assignment-summary"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: 'var(--staff-subtle, var(--v20-card-subsurface))',
                padding: '16px 20px',
                borderRadius: '16px',
                border: '1px solid var(--v20-glass-border)',
                flexWrap: 'wrap',
                gap: '14px',
              }}
            >
              <div>
                <h3 style={{ fontSize: '16.5px', fontWeight: 600, color: 'var(--v20-text-primary)', margin: '0 0 4px' }}>
                  {activeComplaint.heading}
                </h3>
                <div style={{ fontSize: '12.5px', color: 'var(--v20-text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <MapPin size={14} style={{ color: 'var(--v20-accent, #DFA51D)' }} />
                  <span>{activeComplaint.latitude != null && activeComplaint.longitude != null ? `GPS: ${activeComplaint.latitude.toFixed(5)}, ${activeComplaint.longitude.toFixed(5)}` : activeComplaint.locationUnavailable?'Location could not be loaded':'No confirmed GPS available'}</span>
                </div>
              </div>

              {activeComplaint.photoUrl && (
                <div
                  style={{
                    width: '56px',
                    height: '56px',
                    borderRadius: '10px',
                    overflow: 'hidden',
                    cursor: 'zoom-in',
                    border: '1px solid var(--v20-glass-border)',
                    flexShrink: 0,
                  }}
                  onClick={() => setLightboxImg(activeComplaint.photoUrl || null)}
                >
                  <img src={activeComplaint.photoUrl} alt="Thumbnail" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                </div>
              )}
            </div>

            {candidateState==='loading'&&<p role="status" className="complaint-ops-muted">Checking nearby complaints…</p>}
            {candidateState==='error'&&<div role="alert" className="nearby-complaints"><p>Could not check nearby complaints. Retry before assigning.</p><button type="button" className="complaint-ops-secondary" onClick={()=>void refreshCandidates(activeComplaint)}>Retry</button></div>}
            {candidateMatches.length > 0 && (
              <section className="nearby-complaints" aria-label="Nearby complaints">
                <div className="nearby-complaints-heading"><MapPin size={19}/><div><h3>Nearby work found</h3><p>An officer is already handling a complaint within 30 metres. If both complaints are about the same issue, use the same officer and deadline. Otherwise, assign an officer separately.</p></div></div>
                <fieldset disabled={isSubmittingAssign} className="nearby-options">
                  <legend className="sr-only">Choose how to assign this complaint</legend>
                  {candidateMatches.filter(cand=>cand.can_direct_attach&&eligibleOfficers.some(o=>o.user_id===cand.officer_id)).map(cand=><label key={cand.order_id} className="nearby-option" data-selected={selectedAttachOrderId===cand.order_id}>
                    <input type="radio" name="attachOrder" checked={selectedAttachOrderId===cand.order_id} onChange={()=>{setSelectedAttachOrderId(cand.order_id);setSelectedOfficerId(cand.officer_id);}}/>
                    <span><strong>Use the already assigned officer</strong><small>#{cand.anchor_reference} · {cand.officer_name} · {cand.distance_m.toFixed(0)} m away</small></span>
                  </label>)}
                  <label className="nearby-option" data-selected={!selectedAttachOrderId}><input type="radio" name="attachOrder" checked={!selectedAttachOrderId} onChange={()=>setSelectedAttachOrderId(undefined)}/><span><strong>Assign an officer separately</strong><small>Choose an available officer and set a new deadline.</small></span></label>
                </fieldset>
                {selectedAttachOrderId&&<p className="nearby-help">The existing officer, instructions and deadline will be used. This does not restart the timer.</p>}
              </section>
            )}

            {!selectedAttachOrderId && <>
            {/* Officer Selection Roster Grid */}
            <div className="complaint-assignment-section complaint-roster" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--v20-text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  Select field officer
                </span>
                <span style={{ fontSize: '12px', color: 'var(--v20-text-muted)' }}>
                  {eligibleOfficers.length} available
                </span>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))',
                  gap: '14px',
                }}
              >
                {eligibleOfficers.length === 0 && <p role="status" className="complaint-ops-muted">No officer available.</p>}
                {orderedOfficers
                  .map((off) => {
                    const isSelected = selectedOfficerId === off.user_id;
                    return (
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        disabled={isSubmittingAssign}
                        className={`complaint-officer-card ${isSelected ? 'is-selected' : ''}`}
                        key={off.user_id}
                        onClick={() => { if (!assignmentInFlight.current) { setSelectedOfficerId(off.user_id); setSelectedAttachOrderId(undefined); } }}
                        style={{
                          padding: '16px 18px',
                          borderRadius: '16px',
                          background: isSelected ? 'rgba(255, 255, 255, 0.08)' : 'var(--v20-glass-surface)',
                          border: isSelected ? '2px solid rgba(255, 255, 255, 0.45)' : '1px solid var(--v20-glass-border)',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '12px',
                          transition: 'all 160ms cubic-bezier(0.16, 1, 0.3, 1)',
                          boxShadow: isSelected ? '0 4px 20px rgba(0, 0, 0, 0.35)' : 'none',
                        }}
                      >
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}>
                          <div style={{ fontSize: '14.5px', fontWeight: 600, color: 'var(--v20-text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {off.display_name}
                          </div>
                          {off.employee_id && <span style={{ fontSize: '12px', color: 'var(--v20-text-muted)' }}>{off.employee_id}</span>}
                          <span style={{ fontSize: '12px', color: 'var(--v20-text-secondary)' }}>{off.service_area || 'Service area not configured'}</span>{areaMatch(off)&&<small style={{color:'var(--ops-success)'}}>Matches complaint area</small>}
                          <span style={{fontSize:'12px',color:'var(--v20-text-secondary)'}}>{officerRating(off)===null?'Not rated yet':officerRating(off)?.toFixed(1)+' / 5 stars'}{off.ranking_points!==undefined?' · '+off.ranking_points+' points':''}</span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11.5px', color: 'var(--v20-text-muted)' }}>
                            <span style={{ padding: '2px 6px', borderRadius: '4px', background: 'rgba(255,255,255,0.06)' }}>
                              {off.active_cases || 0} Active Cases
                            </span>
                            <span>·</span>
                            <span>{off.verified_cases || 0} Resolved</span>
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                          {isSelected ? (
                            <CheckCircle2 size={20} style={{ color: 'var(--success, #3BC977)' }} />
                          ) : (
                            <div style={{ width: '18px', height: '18px', borderRadius: '50%', border: '1.5px solid var(--v20-glass-border)' }} />
                          )}
                        </div>
                      </button>
                    );
                  })}
              </div>
            </div>

            {/* Permitted Completion Duration */}
            <div className="complaint-assignment-section" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--v20-text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  Resolution deadline
                </span>
                <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--v20-text-primary)' }}>
                  {durationHours} hours
                </span>
              </div>

              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                {[24, 48, 72, 120, 168].map((h) => (
                  <button
                    key={h}
                    type="button"
                    aria-pressed={durationHours === h}
                    className={`v19-nav-tab complaint-duration-option ${durationHours === h ? 'is-active' : ''}`}
                    style={{
                      flex: '1 1 80px',
                      padding: '10px 0',
                      fontSize: '13px',
                      textAlign: 'center',
                      background: durationHours === h ? 'var(--button-primary, #F0ECE3)' : 'rgba(255, 255, 255, 0.05)',
                      color: durationHours === h ? '#101216' : 'var(--v20-text-primary)',
                      border: durationHours === h ? '1px solid rgba(255, 255, 255, 0.8)' : '1px solid var(--v20-glass-border)',
                      fontWeight: durationHours === h ? 700 : 500,
                      borderRadius: '12px',
                    }}
                    onClick={() => setDurationHours(h)}
                  >
                    {h}h ({Math.round(h / 24)}d)
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '4px' }}>
                <span style={{ fontSize: '12px', color: 'var(--v20-text-muted)' }}>Custom Resolution Target:</span>
                <input
                  type="number"
                  aria-label="Custom resolution duration in hours"
                  min={1}
                  max={720}
                  value={durationHours}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    if (!isNaN(val) && val > 0) setDurationHours(val);
                  }}
                  style={{
                    width: '84px',
                    padding: '6px 12px',
                    borderRadius: '10px',
                    background: 'var(--staff-subtle, var(--v20-card-subsurface))',
                    border: '1px solid var(--v20-glass-border)',
                    color: 'var(--v20-text-primary)',
                    fontSize: '13px',
                    fontFamily: 'var(--v20-font-number, monospace)',
                    outline: 'none',
                  }}
                />
                <span style={{ fontSize: '12px', color: 'var(--v20-text-muted)' }}>hours</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--v20-text-muted)' }}>
                <Clock size={14} style={{ color: 'var(--v20-text-secondary)' }} />
                <span>The countdown starts when you assign the job.</span>
              </div>
            </div>

            {/* Supervisor Instructions */}
            <div className="complaint-assignment-section" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--v20-text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Supervisor instructions (optional)
              </span>
              <textarea
                rows={3}
                aria-label="Supervisor instructions"
                maxLength={1200}
                placeholder="Add instructions for the officer…"
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                style={{
                  width: '100%',
                  padding: '12px 16px',
                  borderRadius: '14px',
                  background: 'var(--staff-subtle, var(--v20-card-subsurface))',
                  border: '1.5px solid var(--v20-glass-border)',
                  color: 'var(--v20-text-primary)',
                  fontSize: '13.5px',
                  resize: 'none',
                  boxSizing: 'border-box',
                  outline: 'none',
                  lineHeight: 1.5,
                }}
              />
            </div>

            <p className="complaint-ops-muted">If left blank, the officer will receive the standard instruction to inspect the issue and take appropriate action.</p>
            </>}
            {/* Bottom Action Controls */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: '14px',
                paddingTop: '20px',
                borderTop: '1px solid var(--v20-glass-border)',
              }}
            >
              <button
                type="button"
                className="v19-nav-tab"
                disabled={isSubmittingAssign}
                onClick={() => { candidateRequest.current++;setIsAssignOpen(false); setAssignmentSnapshot(null); }}
                style={{ padding: '10px 22px', fontSize: '13px' }}
              >
                Cancel
              </button>

              <button
                type="button"
                className="complaint-ops-primary complaint-assign-confirm"
                disabled={!selectedOfficerId || isSubmittingAssign || candidateState!=='ready'}
                style={{
                  background: 'var(--button-primary, #F0ECE3)',
                  color: '#101216',
                  fontWeight: 700,
                  border: 'none',
                  borderRadius: '9999px',
                  padding: '11px 28px',
                  fontSize: '13.5px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  boxShadow: '0 4px 18px rgba(0,0,0,0.35)',
                }}
                onClick={handleConfirmAssign}
              >
                <Send size={15} />
                <span>{isSubmittingAssign ? 'Assigning…' : selectedAttachOrderId ? 'Confirm linked assignment' : 'Confirm Assignment'}</span>
              </button>
            </div>
          </div>
        ) : (
          /* Dedicated Reading Detail View */
          <div
            className="v19-glass-card v20-complaint-detail complaint-detail-shell"
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '24px',
              padding: '36px 40px',
              boxSizing: 'border-box',
            }}
          >
            {/* Header row with back button */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                borderBottom: '1px solid var(--v20-glass-border)',
                paddingBottom: '16px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <button
                  type="button"
                  className="v19-nav-tab"
                  onClick={() => onBackToOfficer ? onBackToOfficer() : setSelectedComplaintId(null)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}
                >
                  <ArrowLeft size={15} />
                  <span>{onBackToOfficer ? 'Back to officer' : 'Back to Inbox'}</span>
                </button>
                <span className="v20-ref-num" style={{ fontSize: '13.5px' }}>
                  REF #{activeComplaint.referenceNumber}
                </span>
                <span style={{ fontSize: '12px', color: 'var(--v20-text-muted)' }}>
                  · Submitted {new Date(activeComplaint.submittedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span
                  className={`v19-priority-square ${activeComplaint.priority.toLowerCase()}`}
                  style={{ width: 'auto', height: 'auto', padding: '4px 10px', borderRadius: '6px', fontSize: '11px' }}
                >
                  {activeComplaint.priority.toUpperCase()} PRIORITY
                </span>
              </div>
            </div>

            <header className="complaint-detail-title">
              <span className="complaint-detail-eyebrow">Citizen incident report</span>
              <h3>{activeComplaint.heading.replace(/\s+in\s+Not identified$/i, '')}</h3>
              <div className="complaint-detail-meta">
                <span className="complaint-detail-status">{activeComplaint.status==='resolved'?'Resolved':activeComplaint.departmentScopeStatus==='rejected'?'Department scope closed':activeComplaint.workOrderStatus==='verified'?'Work verified · closure pending':activeComplaint.workOrderStatus ? activeComplaint.workOrderStatus.replaceAll('_',' ') : activeComplaint.status.replaceAll('_',' ')}</span>
                {activeComplaint.assignedOfficerName && <span>Assigned to {activeComplaint.assignedOfficerName}</span>}
              </div>
            </header>
            <section className="complaint-detail-section">
              <h4>Citizen Complaint Narrative</h4>
              <p className="complaint-detail-narrative">{activeComplaint.sanitizedText || activeComplaint.rawText || activeComplaint.factualSummary}</p>
            </section>
            <div className="complaint-detail-evidence-grid">
              <section className="complaint-detail-section">
                <h4><MapPin size={17}/> Incident location</h4>
                <div className="complaint-location-caption">
                  <strong>{activeComplaint.publicPlace || 'Location unspecified'}{activeComplaint.locality && activeComplaint.locality !== 'Not identified' ? `, ${activeComplaint.locality}` : ''}</strong>
                  {activeComplaint.latitude != null && activeComplaint.longitude != null ? <>
                    <span>GPS: {activeComplaint.latitude.toFixed(5)}, {activeComplaint.longitude.toFixed(5)}</span>
                    <a className="complaint-ops-secondary" href={`https://www.google.com/maps/dir/?api=1&destination=${activeComplaint.latitude},${activeComplaint.longitude}`} target="_blank" rel="noopener noreferrer">Open directions ↗</a>
                  </> : <span>{activeComplaint.locationUnavailable?'Location could not be loaded. Refresh to retry.':'No precise GPS coordinates recorded'}</span>}
                </div>
                {activeComplaint.latitude != null && activeComplaint.longitude != null && <div className="complaint-detail-map"><AuthorizedComplaintMap latitude={activeComplaint.latitude} longitude={activeComplaint.longitude} label={activeComplaint.referenceNumber}/></div>}
              </section>
              <section className="complaint-detail-section">
                <h4>Citizen Photographic Evidence</h4>
                {activeComplaint.photoUrl ? <button type="button" className="complaint-detail-photo" onClick={() => setLightboxImg(activeComplaint.photoUrl || null)} aria-label="Inspect citizen photograph"><img src={activeComplaint.photoUrl} alt="Citizen evidence thumbnail"/><span>Inspect fullscreen ↗</span></button> : <div className="complaint-detail-empty">No accessible photograph attached.</div>}
              </section>
            </div>

            {activeComplaint.status === 'under_review' && <strong style={{ fontSize: 18, fontWeight: 900 }}>NEEDS REVIEW</strong>}
            {/* 5. Reject & Accept Controls */}
            {!onBackToOfficer && <div className="complaint-detail-actions"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: '14px',
                paddingTop: '16px',
                borderTop: '1px solid var(--v20-glass-border)',
              }}
            >
              {onCloseComplaint && activeComplaint.workOrderStatus==='verified' && !['resolved','rejected'].includes(activeComplaint.status) && activeComplaint.primaryDepartmentId===departmentId && <button type="button" className="complaint-ops-primary" onClick={()=>{setClosureReason('');setClosureError('');setClosureOpen(true);}}>Review final closure</button>}
              {activeComplaint.departmentScopeStatus!=='rejected' && onTransferComplaint && ['submitted','assigned','accepted','in_progress','partly_resolved'].includes(activeComplaint.status) && (!activeComplaint.workOrderId || ['assigned','in_progress','returned'].includes(activeComplaint.workOrderStatus || '')) && <button type="button" className="v19-nav-tab" onClick={() => { setTransferTarget(''); setTransferReason(''); setTransferError(''); setTransferOpen(true); }}>Transfer complaint</button>}
              {!activeComplaint.workOrderId && activeComplaint.departmentScopeStatus!=='rejected' && !['resolved','rejected','under_review','submitted'].includes(activeComplaint.status) && <>
              <button
                type="button"
                className="v19-nav-tab"
                style={{
                  color: 'var(--danger)',
                  background: 'rgba(229,57,53,0.12)',
                  border: '1px solid rgba(229,57,53,0.3)',
                  padding: '10px 22px',
                  fontWeight: 600,
                }}
                onClick={() => {setRejectError('');setRejectReason('');setIsRejectOpen(true);}}
              >
                Reject Complaint
              </button>

              <button
                type="button"
                className="v19-nav-tab"
                style={{
                  background: 'var(--button-primary, #F0ECE3)',
                  color: '#101216',
                  fontWeight: 700,
                  padding: '10px 26px',
                  borderRadius: '9999px',
                  border: 'none',
                  boxShadow: '0 4px 16px rgba(0,0,0,0.35)',
                }}
                onClick={handleOpenAssign}
              >
                Accept &amp; Assign ↗
              </button>
              </>}
            </div>}
          </div>
        )
      ) : complaintTab==='new' && (routingReviewCount||0)>0 && parallaxItems.length===0 ? null : (
        /* Full-Width Scroll-Linked Parallax Complaint List */
        <ParallaxComplaintList
          items={parallaxItems}
          selectedId={selectedComplaintId}
          onSelectItem={(item) => setSelectedComplaintId(item.id)}
          emptyMessage={isLoading ? 'Loading actionable complaints…' : 'No complaints in this view.'}
        />
      )}

      {transferOpen && <div className="v19-lightbox-backdrop" role="dialog" aria-modal="true" aria-label="Transfer complaint">
        <div className="v19-glass-card complaint-transfer-panel">
          <h3>Transfer complaint</h3><p className="complaint-ops-muted">Choose the responsible department and provide a reason for the transfer.</p>
          {activeComplaint?.workOrderId && <p>Transfer removes only this complaint from the current assignment. Other linked complaints continue. Submitted or approved evidence must be reviewed first.</p>}
          <label>Destination department<select value={transferTarget} disabled={transferBusy} onChange={e => setTransferTarget(e.target.value)} style={{ display: 'block', width: '100%' }}>
            <option value="">Select department</option>
            {Object.values(KARACHI_DEPARTMENTS).filter(d => d.id !== departmentId).map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select></label>
          <label>Reason<textarea value={transferReason} maxLength={500} disabled={transferBusy} onChange={e => setTransferReason(e.target.value)} style={{ display: 'block', width: '100%' }} /></label>
          {transferError && <p role="alert">{transferError}</p>}
          <div className="complaint-ops-actions"><button type="button" className="complaint-ops-secondary" disabled={transferBusy} onClick={() => setTransferOpen(false)}>Cancel</button><button type="button" className="complaint-ops-primary" disabled={transferBusy || !transferTarget || transferReason.trim().length < 5} onClick={() => void handleTransfer()}>{transferBusy ? 'Transferring…' : 'Confirm transfer'}</button></div>
        </div>
      </div>}
      {transferNotice && <div className="v19-lightbox-backdrop" role="dialog" aria-modal="true" aria-label="Transfer confirmed"><div className="v19-glass-card" style={{ padding: 24 }}><h3>Complaint transferred successfully.</h3><button type="button" onClick={() => setTransferNotice(false)}>Close</button></div></div>}
      {closureOpen && <div className="v19-lightbox-backdrop" role="dialog" aria-modal="true" aria-label="Final complaint closure"><div className="v19-glass-card complaint-transfer-panel">
      <h3>Final complaint closure</h3><p>All responsible departments must have verified evidence. Close only after citizen confirmation or the documented 72-hour nonresponse period.</p>
      <label>Nonresponse reason (only if citizen has not confirmed)<textarea maxLength={1200} rows={4} value={closureReason} disabled={closureBusy} onChange={e=>setClosureReason(e.target.value)} style={{display:'block',width:'100%'}}/></label>
      {closureError&&<p role="alert">{closureError}</p>}
      <div className="complaint-ops-actions"><button type="button" className="complaint-ops-secondary" disabled={closureBusy} onClick={()=>setClosureOpen(false)}>Cancel</button><button type="button" className="complaint-ops-primary" disabled={closureBusy} onClick={()=>void handleClose()}>{closureBusy?'Checking…':'Confirm final closure'}</button></div>
      </div></div>}
      {/* Rejection Reason Modal */}
      {isRejectOpen && (
        <div className="v19-lightbox-backdrop" role="dialog" aria-modal="true" aria-label="Reject complaint">
          <div className="v19-glass-card" style={{ width: '100%', maxWidth: '480px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '16px', fontWeight: 600, color: 'var(--v20-text-primary)' }}>
                Reject Complaint #{activeComplaint?.referenceNumber}
              </span>
              <button type="button" className="v19-action-icon-btn" onClick={() => setIsRejectOpen(false)}>
                <X size={14} />
              </button>
            </div>

            <p style={{ fontSize: '12.5px', color: 'var(--v20-text-secondary)', margin: 0, lineHeight: 1.5 }}>
              Provide a reason for rejecting this department’s scope. Other responsible departments will continue their work. The decision is audited.
            </p>

            {rejectError&&<p role="alert">{rejectError}</p>}
            <textarea
              rows={3}
              placeholder="Jurisdiction belongs to provincial highway authority, duplicate report, out of municipal scope..."
              maxLength={500}
              disabled={isSubmittingReject}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: '12px',
                background: 'var(--staff-subtle, var(--v20-card-subsurface))',
                border: '1.5px solid var(--v20-glass-border)',
                color: 'var(--v20-text-primary)',
                fontSize: '13px',
                resize: 'none',
                boxSizing: 'border-box',
              }}
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button type="button" className="v19-nav-tab" onClick={() => setIsRejectOpen(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="v19-nav-tab"
                disabled={rejectReason.trim().length < 5 || isSubmittingReject}
                style={{ background: '#EF5350', color: '#FFFFFF', fontWeight: 600, border: 'none' }}
                onClick={handleConfirmReject}
              >
                {isSubmittingReject ? 'Rejecting…' : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </div>
      )}

      {assignmentError && (
        <div className="v19-lightbox-backdrop" role="dialog" aria-modal="true" aria-label="Assignment unavailable">
          <div className="v19-glass-card" style={{ maxWidth: '460px', width: '100%', padding: '28px', display: 'grid', gap: '16px' }}>
            <h3 style={{ margin: 0 }}>Assignment unavailable</h3>
            <p role="alert" style={{ margin: 0 }}>{assignmentError}</p>
            <button type="button" className="v20-landing-btn v20-landing-btn-primary" onClick={() => setAssignmentError(null)}>Close</button>
          </div>
        </div>
      )}

      {/* Centered Assignment Success Confirmation Modal Dialog */}
      {isAssignSuccessOpen && (
        <div className="v19-lightbox-backdrop" role="dialog" aria-modal="true" aria-label="Assignment Confirmed">
          <div
            className="v19-glass-card"
            style={{
              maxWidth: '460px',
              width: '100%',
              padding: '36px 32px',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '16px',
              borderRadius: '28px',
              background: 'var(--v20-glass-surface)',
              border: '1.5px solid var(--v20-glass-border)',
              boxShadow: '0 24px 64px rgba(0, 0, 0, 0.6)',
            }}
          >
            <div
              style={{
                width: '60px',
                height: '60px',
                borderRadius: '50%',
                background: 'rgba(67, 160, 71, 0.16)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--success)',
                border: '1.5px solid rgba(67, 160, 71, 0.35)',
              }}
            >
              <CheckCircle2 size={34} />
            </div>

            <h3 style={{ fontSize: '20px', fontWeight: 700, margin: 0, color: 'var(--v20-text-primary)' }}>
              Work Order Dispatched
            </h3>

            <p style={{ fontSize: '13.5px', color: 'var(--v20-text-secondary)', margin: 0, lineHeight: 1.55 }}>
              Complaint <strong style={{ color: 'var(--v20-text-primary)' }}>#{assignedDetails?.refNum}</strong> has been assigned to <strong style={{ color: 'var(--text-primary, #F3EEE4)' }}>{assignedDetails?.officerName}</strong> {assignedDetails?.deadlineHours ? `with a ${assignedDetails.deadlineHours}h resolution deadline.` : 'under the existing job and deadline.'}
            </p>

            <button
              type="button"
              className="v20-landing-btn v20-landing-btn-primary"
              style={{ width: '100%', justifyContent: 'center', marginTop: '10px' }}
              onClick={() => {
                setIsAssignSuccessOpen(false);
                setSelectedOfficerId('');
                setInstructions('');
                setSelectedComplaintId(null);
              }}
            >
              <span>Return to Complaints Queue</span>
              <span className="v20-btn-arrow" aria-hidden="true">↗</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
