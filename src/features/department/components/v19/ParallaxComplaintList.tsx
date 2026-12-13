import React from 'react';
import { MapPin, ArrowUpRight } from 'lucide-react';
import './complaint-operations.css';

export interface ParallaxComplaintItem {
  id: string;
  referenceNumber: string;
  heading: string;
  publicLocation: string;
  priority: 'critical' | 'urgent' | 'high' | 'normal' | 'medium' | 'routine';
  status: string;
  submittedAt: string;
}

export interface ParallaxComplaintListProps {
  items: ParallaxComplaintItem[];
  onSelectItem: (item: ParallaxComplaintItem) => void;
  selectedId?: string | null;
  emptyMessage?: string;
}

// Stable, readable operational cards; no scroll-linked opacity or transforms.
export const ParallaxComplaintList: React.FC<ParallaxComplaintListProps> = ({
  items,
  onSelectItem,
  selectedId,
  emptyMessage = 'No actionable complaints in this view.',
}) => {
  if (items.length === 0) {
    return (
      <div className="v19-glass-card v20-empty-card" style={{ padding: '64px 32px', textAlign: 'center', color: 'var(--v20-text-muted)' }}>
        <p style={{ margin: 0, fontSize: '15px', fontWeight: 500 }}>{emptyMessage}</p>
      </div>
    );
  }

  const priorityLabelMap: Record<string, string> = {
    critical: 'Critical',
    urgent: 'Urgent',
    high: 'High',
    normal: 'Normal',
    medium: 'Medium',
    routine: 'Routine',
  };

  return <div className="staff-complaint-list v19-parallax-viewport v20-parallax-stack-container">
    {items.map(item=>{
      const priorityKey=item.priority.toLowerCase();
      const review=/review/i.test(item.status)&&!/verification/i.test(item.status);
      return <div key={item.id} className="v20-card-wrapper">
        <button type="button" className={`staff-complaint-card v19-glass-card v19-parallax-card v20-horizontal-complaint-card ${selectedId===item.id?'is-selected':''}`} data-review={review} aria-label={`Complaint ${item.referenceNumber}: ${item.heading}`} onClick={()=>onSelectItem(item)}>
          <div className="staff-complaint-meta"><span className="v20-ref-num">#{item.referenceNumber}</span><span className="v20-card-date">{item.submittedAt}</span></div>
          <div className="staff-complaint-body"><h4 className="v20-card-title">{item.heading}</h4></div>
          <div className="staff-complaint-bottom"><span className="v20-card-location"><MapPin size={15} aria-hidden="true"/><span>{item.publicLocation}</span></span></div><div className="staff-complaint-indicators"><span className={`v20-priority-badge ${priorityKey}`}>{priorityLabelMap[priorityKey]||item.priority}</span><span className="staff-complaint-status" data-review={review}>{item.status}</span></div><span className="staff-complaint-open">Open complaint <ArrowUpRight size={15} aria-hidden="true"/></span>
        </button>
      </div>;
    })}
  </div>;
};
