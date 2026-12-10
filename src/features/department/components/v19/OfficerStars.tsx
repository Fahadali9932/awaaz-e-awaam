import { Star } from 'lucide-react';
import './complaint-operations.css';
/** Preserve the existing performance score; render five accurately filled stars. */
export function OfficerStars({ rating }: { rating: string }) {
  const value = Number(rating);
  const rated = Number.isFinite(value);
  return <span className="officer-stars" aria-label={rated ? `Rating ${rating} out of 5` : 'Not rated yet'}>
    <span className="officer-star-icons" aria-hidden="true">{Array.from({length:5},(_,index)=><span className="officer-star" key={index}><Star size={17}/><span className="officer-star-fill" style={{width:`${rated ? Math.max(0,Math.min(1,value-index))*100 : 0}%`}}><Star size={17} fill="currentColor"/></span></span>)}</span>
    <strong>{rated ? rating : 'Not rated yet'}</strong>
  </span>;
}
