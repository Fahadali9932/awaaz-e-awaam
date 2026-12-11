import type { HeadIndependentComplaintRow } from '../../../../services/CaseOperationsService';
import React, { useState } from 'react';
import { type DepartmentWorkOrder, type DepartmentProof } from '../../services/fieldOperations';
import { ImageLightbox } from './ImageLightbox';
import { CheckCircle2, RotateCcw, X, AlertTriangle } from 'lucide-react';

export interface HodVerificationViewProps {
  departmentId?: string;
  departmentCode: string;
  orders: DepartmentWorkOrder[];
  proofs: Record<string, DepartmentProof>;
  complaints?: HeadIndependentComplaintRow[];
  officerNames?: Record<string,string>;
  flags?: React.ReactNode;
  onApproveResolution: (orderId: string, note?: string) => Promise<void>;
  onReturnCorrection: (orderId: string, reason: string, correctionHours: number) => Promise<void>;
  isLoading?: boolean;
  requireSignedEvidence?: boolean;
}

/**
 * V19 Dedicated HOD Verification View
 * Features:
 * - Completely separate queue for work orders pending verification (status: pending_review)
 * - Transparent glass containers & parallax styling
 * - Dual-evidence photo inspection (Citizen before vs Officer after) with Lightbox
 * - 30m Haversine GPS radius verification badge
 * - Evidence integrity / synthetic screening results
 * - Approve Resolution & Return for Correction actions
 */
export const HodVerificationView: React.FC<HodVerificationViewProps> = ({
  departmentCode,
  orders,
  proofs,
  complaints = [],
  officerNames = {},
  flags,
  onApproveResolution,
  onReturnCorrection,
  requireSignedEvidence = false,
}) => {
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [lightboxImg, setLightboxImg] = useState<string | null>(null);
  const [lightboxCaption, setLightboxCaption] = useState<string>('');

  // Correction Modal State
  const [isCorrectionOpen, setIsCorrectionOpen] = useState(false);
  const [correctionNote, setCorrectionNote] = useState('');
  const [correctionHours, setCorrectionHours] = useState(48);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [approvalNote, setApprovalNote] = useState('');

  // Filter only verification-pending work orders
  const pendingOrders = orders.filter((o) => o.status === 'pending_review');

  const activeOrder = orders.find((o) => o.id === selectedOrderId) || null;
  const activeProof = activeOrder ? proofs[activeOrder.id] : null;
  const needsJustification = !!activeProof && (activeProof.location_result !== 'near' || activeProof.duplicate_warning || activeProof.provisional_location_match);
  const afterUrl = activeProof?.signed_url || (!requireSignedEvidence ? activeProof?.storage_path : undefined);
  const citizenReport = activeOrder ? complaints.find(c=>c.id===activeOrder.anchor_complaint_id) : undefined;
  const beforeUrl = citizenReport?.photoUrl || (!requireSignedEvidence ? activeProof?.before_signed_url || activeProof?.before_storage_path : undefined);

  const handleApprove = async () => {
    if (!activeOrder || !afterUrl || isSubmitting || (needsJustification && approvalNote.trim().length < 20)) return;
    setActionError(null);
    setIsSubmitting(true);
    try {
      await onApproveResolution(activeOrder.id, approvalNote.trim());
      setApprovalNote('');
      setSelectedOrderId(null);
    } catch (error) { setActionError(error instanceof Error ? error.message : 'Approval failed.'); } finally {
      setIsSubmitting(false);
    }
  };

  const handleReturnConfirm = async () => {
    if (!activeOrder || !correctionNote.trim()) return;
    setActionError(null);
    setIsSubmitting(true);
    try {
      await onReturnCorrection(activeOrder.id, correctionNote.trim(), correctionHours);
      setIsCorrectionOpen(false);
      setCorrectionNote('');
      setSelectedOrderId(null);
    } catch (error) { setActionError(error instanceof Error ? error.message : 'Correction request failed.'); } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div data-testid="v19-hod-verification" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {actionError && <p role="alert">{actionError}</p>}
      {/* Lightbox for full evidence inspection */}
      <ImageLightbox
        imageUrl={lightboxImg}
        caption={lightboxCaption}
        onClose={() => setLightboxImg(null)}
        watermarkText={`${departmentCode} · HOD VERIFICATION`}
      />

      {!activeOrder && flags}
      {/* Header */}
      <div>
        <h2 style={{ fontSize: '24px', fontWeight: 600, letterSpacing: '-0.02em', margin: 0, color: 'var(--v19-text-primary)' }}>
          Work verification
        </h2>

      </div>

      {pendingOrders.length === 0 ? (
        <div className="v19-glass-card" style={{ padding: '64px', textAlign: 'center', color: 'var(--v20-text-muted)', borderRadius: '24px', background: 'var(--v20-glass-surface)', border: '1.5px solid var(--v20-glass-border)' }}>
          <CheckCircle2 size={36} style={{ color: 'var(--success, #3BC977)', margin: '0 auto 12px' }} />
          <h3 style={{ fontSize: '18px', fontWeight: 600, color: 'var(--v20-text-primary)', margin: '0 0 6px' }}>
            No work awaiting review
          </h3>

        </div>
      ) : activeOrder ? (
        /* Dedicated Full-Width Verification Inspection View */
        <div
          className="v19-glass-card v20-verification-detail"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '24px',
            padding: '36px 40px',
            boxSizing: 'border-box',
          }}
        >
          {/* Header row with back button and close */}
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
                onClick={() => setSelectedOrderId(null)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}
              >
                <span>← Back to Queue</span>
              </button>
              <span className="v20-ref-num" style={{ fontSize: '13.5px' }}>
                ORDER #{activeOrder.id.slice(0, 8)}
              </span>
              <span style={{ fontSize: '12px', color: 'var(--v20-text-muted)' }}>
                {officerNames[activeOrder.officer_id] || 'Assigned officer'}
              </span>
            </div>

            <button
              type="button"
              className="v19-action-icon-btn"
              onClick={() => setSelectedOrderId(null)}
              aria-label="Close detail view"
            >
              <X size={15} />
            </button>
          </div>

          {/* Centered Task Title */}
          <div style={{ textAlign: 'center', padding: '6px 12px' }}>
            <h3 style={{ fontSize: 'clamp(22px, 2.4vw, 28px)', fontWeight: 700, color: 'var(--v20-text-primary)', margin: 0, letterSpacing: '-0.02em' }}>
              {(citizenReport?.heading || activeOrder.case_label).replace(/\s+in\s+Not identified$/i,'')}
            </h3>
          </div>

          <section aria-label="Original complaint" style={{display:'grid',gap:8,padding:'16px 18px',border:'1px solid var(--v20-glass-border)',borderRadius:14}}>
            <h4 style={{margin:0,fontSize:12,fontWeight:700,color:'var(--v20-text-muted)',textTransform:'uppercase',letterSpacing:'0.05em'}}>Original complaint</h4>
            <p style={{margin:0,fontSize:14,lineHeight:1.65,whiteSpace:'pre-wrap',overflowWrap:'anywhere',color:'var(--v20-text-primary)'}}>{citizenReport?.sanitizedText?.trim() || 'Complaint text unavailable.'}</p>
          </section>

          {/* Dual-Evidence Photo Inspection (Citizen Before vs Officer After) */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' }}>
            {/* Citizen Before Photo */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--v20-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Citizen photo
              </span>
              <div
                style={{
                  position: 'relative',
                  borderRadius: '16px',
                  overflow: 'hidden',
                  height: '240px',
                  background: 'rgba(0,0,0,0.3)',
                  border: '1.5px solid var(--v20-glass-border)',
                  cursor: 'zoom-in',
                }}
                onClick={() => {
                  if (beforeUrl) {
                    setLightboxImg(beforeUrl);
                    setLightboxCaption('Citizen photo');
                  }
                }}
              >
                {beforeUrl ? (
                  <img
                    src={beforeUrl}
                    alt="Before work evidence"
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', fontSize: '13px', color: 'var(--v20-text-muted)' }}>
                    Citizen photo unavailable
                  </div>
                )}
                {beforeUrl && <span style={{ position: 'absolute', bottom: '10px', right: '10px', fontSize: '11px', fontWeight: 600, padding: '4px 10px', borderRadius: '9999px', background: 'rgba(0,0,0,0.65)', color: '#FFFFFF' }}>
                  View photo ↗
                </span>}
              </div>
            </div>

            {/* Officer Completed Photo */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--v20-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Completed work photo
              </span>
              <div
                style={{
                  position: 'relative',
                  borderRadius: '16px',
                  overflow: 'hidden',
                  height: '240px',
                  background: 'rgba(0,0,0,0.3)',
                  border: '1.5px solid var(--v20-glass-border)',
                  cursor: 'zoom-in',
                }}
                onClick={() => {
                  if (afterUrl) {
                    setLightboxImg(afterUrl);
                    setLightboxCaption('Officer completed field evidence');
                  }
                }}
              >
                {afterUrl ? (
                  <img
                    src={afterUrl}
                    alt="Officer completed field evidence"
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', fontSize: '13px', color: 'var(--v20-text-muted)' }}>
                    Completed photo unavailable
                  </div>
                )}
                {afterUrl && <span style={{ position: 'absolute', bottom: '10px', right: '10px', fontSize: '11px', fontWeight: 600, padding: '4px 10px', borderRadius: '9999px', background: 'rgba(0,0,0,0.65)', color: '#FFFFFF' }}>
                  View photo ↗
                </span>}
              </div>
            </div>
          </div>

          <div style={{display:'flex',flexWrap:'wrap',alignItems:'center',gap:16,padding:'14px 18px',border:'1px solid var(--v20-glass-border)',borderRadius:14,color:'var(--v20-text-primary)'}}>
            <span style={{fontWeight:600}}>Location</span>
            <span>{activeProof?.location_result==='near'&&!activeProof.provisional_location_match?'Verified':activeProof?.provisional_location_match?'Provisional match':'Not verified'}</span>
            {activeProof?.location_result!=='near'&&<span style={{display:'inline-flex',alignItems:'center',gap:6,color:'var(--v19-amber,#E59B2F)'}}><AlertTriangle size={15}/>Review location</span>}
            {activeProof?.duplicate_warning&&<span style={{display:'inline-flex',alignItems:'center',gap:6,color:'var(--v19-amber,#E59B2F)'}}><AlertTriangle size={15}/>Possible duplicate photo</span>}
            {!afterUrl&&<span role="alert">Completed photo unavailable</span>}
          </div>

          {needsJustification && <label className="complaint-ops-muted" style={{display:'grid',gap:8}}>Approval justification (at least 20 characters)<textarea aria-label="Approval justification" rows={3} maxLength={1200} value={approvalNote} disabled={isSubmitting} onChange={e=>setApprovalNote(e.target.value)} style={{width:'100%',padding:12,borderRadius:10,boxSizing:'border-box'}} placeholder="Document why the evidence is sufficient despite the warning."/></label>}
          {/* Action Controls */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '14px', borderTop: '1px solid var(--v20-glass-border)', paddingTop: '20px' }}>
            <button
              type="button"
              className="v19-nav-tab"
              style={{ color: 'var(--warning, #E59B2F)', background: 'rgba(229, 155, 47, 0.12)', border: '1px solid rgba(229, 155, 47, 0.3)', padding: '10px 22px', fontWeight: 600, borderRadius: '9999px' }}
              onClick={() => setIsCorrectionOpen(true)}
            >
              <RotateCcw size={15} style={{ marginRight: '6px' }} />
              <span>Return for Correction</span>
            </button>

            <button
              type="button"
              className="v19-nav-tab"
              disabled={isSubmitting || !afterUrl || (needsJustification && approvalNote.trim().length < 20)}
              style={{
                background: 'var(--button-primary, #F0ECE3)',
                color: '#101216',
                fontWeight: 700,
                padding: '10px 26px',
                borderRadius: '9999px',
                border: 'none',
                boxShadow: '0 4px 16px rgba(0,0,0,0.35)',
              }}
              onClick={handleApprove}
            >
              <CheckCircle2 size={16} style={{ marginRight: '6px' }} />
              <span>{isSubmitting ? 'Approving…' : 'Approve evidence'}</span>
            </button>
          </div>
        </div>
      ) : (
        /* Full-Width Queue List */
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {pendingOrders.map((order) => {
            const isSelected = selectedOrderId === order.id;
            const proof = proofs[order.id];

            return (
              <div
                key={order.id}
                className={`v19-glass-card v19-parallax-card v20-horizontal-complaint-card ${isSelected ? 'is-selected' : ''}`}
                onClick={() => {setApprovalNote('');setActionError(null);setSelectedOrderId(order.id);}}
                style={{ cursor: 'pointer' }}
              >
                <div className="v20-card-top-row">
                  <div className="v20-card-meta">
                    <span className="v20-ref-num">
                      ORDER #{order.id.slice(0, 8)}
                    </span>
                    <span className="v20-card-date">
                      {officerNames[order.officer_id] || 'Assigned officer'}
                    </span>
                  </div>

                  <div>
                    {proof?.location_result === 'near' ? (
                      <span className="v20-priority-badge routine">
                        Location verified
                      </span>
                    ) : (
                      <span className="v20-priority-badge high">
                        {proof?.provisional_location_match?'Provisional match':'GPS Review'}
                      </span>
                    )}
                  </div>
                </div>

                <h4 className="v20-card-title">
                  {order.case_label.replace(/\s+in\s+Not identified$/i,'')}
                </h4>

                <div className="v20-card-bottom-row">
                  <div className="v20-card-location">
                    <span>Submitted: {order.started_at ? new Date(order.started_at).toLocaleDateString() : 'Recent'}</span>
                  </div>

                  <div className="v20-card-actions-hint">
                    <span className="v20-status-capsule">
                      Pending Review
                    </span>
                    <span className="v20-arrow-circle">
                      ›
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Return for Correction Modal */}
      {isCorrectionOpen && (
        <div className="v19-lightbox-backdrop" role="dialog" aria-modal="true" aria-label="Return for correction">
          <div className="v19-glass-card" style={{ width: '100%', maxWidth: '460px', display: 'flex', flexDirection: 'column', gap: '16px', borderRadius: '24px', background: 'var(--v20-glass-surface)', border: '1.5px solid var(--v20-glass-border)', boxShadow: '0 24px 64px rgba(0, 0, 0, 0.6)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--warning, #E59B2F)' }}>
              <span style={{ fontSize: '16px', fontWeight: 600 }}>Return Work for Correction</span>
              <button type="button" className="v19-action-icon-btn" style={{ width: '28px', height: '28px' }} onClick={() => setIsCorrectionOpen(false)}>
                <X size={14} />
              </button>
            </div>

            <p style={{ fontSize: '12.5px', color: 'var(--v20-text-secondary)', margin: 0 }}>
              Specify the corrective actions required by the field officer and establish a revised correction deadline.
            </p>

            <textarea
              rows={3}
              placeholder="e.g. Surface patch requires additional seal coat; photo unclear..."
              value={correctionNote}
              onChange={(e) => setCorrectionNote(e.target.value)}
              style={{ width: '100%', padding: '10px', borderRadius: '12px', background: 'var(--v20-card-subsurface)', border: '1px solid var(--v20-glass-border)', color: 'var(--v20-text-primary)', fontSize: '13px', boxSizing: 'border-box' }}
            />

            <div>
              <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--v20-text-muted)', textTransform: 'uppercase' }}>
                Correction Deadline Extension: {correctionHours}h
              </span>
              <div style={{ display: 'flex', gap: '8px', marginTop: '6px' }}>
                {[24, 48, 72].map((h) => (
                  <button
                    key={h}
                    type="button"
                    className={`v19-nav-tab ${correctionHours === h ? 'is-active' : ''}`}
                    style={{ flex: 1, padding: '6px 0', fontSize: '12px', textAlign: 'center', borderRadius: '10px', background: correctionHours === h ? 'var(--button-primary, #F0ECE3)' : 'rgba(255, 255, 255, 0.05)', color: correctionHours === h ? '#101216' : 'var(--v20-text-secondary)', border: correctionHours === h ? '1px solid rgba(255, 255, 255, 0.8)' : '1px solid var(--v20-glass-border)', fontWeight: correctionHours === h ? 700 : 500 }}
                    onClick={() => setCorrectionHours(h)}
                  >
                    +{h}h
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '8px' }}>
              <button type="button" className="v19-nav-tab" onClick={() => setIsCorrectionOpen(false)}>Cancel</button>
              <button type="button" disabled={!correctionNote.trim() || isSubmitting} className="v19-nav-tab" style={{ background: 'var(--warning, #E59B2F)', color: '#101216', fontWeight: 700, borderRadius: '9999px', border: 'none', padding: '9px 20px' }} onClick={handleReturnConfirm}>
                {isSubmitting ? 'Submitting…' : 'Confirm Return'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
