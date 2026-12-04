import { useCallback, useEffect, useState } from 'react';
import { attendanceLabels, staffManagement, type AttendanceSummary } from '../../services/staffManagement';

export function OfficerAttendanceSection({departmentId,officerId,onStatus}:{departmentId:string;officerId:string;onStatus:(status:string)=>void}) {
  const [summary,setSummary]=useState<AttendanceSummary|null>(null);
  const [cutoff,setCutoff]=useState('10:00');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');
  const load=useCallback(async()=>{
    const result=await staffManagement.attendance(departmentId,officerId);
    setSummary(result); setCutoff(result.nextCutoff||result.cutoff||'10:00');
    onStatus(result.days[0] ? attendanceLabels[result.days[0].status] : 'Not scheduled');
  },[departmentId,officerId,onStatus]);
  useEffect(()=>{
    let active=true;
    setSummary(null);setError('');setMessage('');onStatus('Checking…');
    staffManagement.attendance(departmentId,officerId).then(result=>{
      if(!active)return;
      setSummary(result);setCutoff(result.nextCutoff||result.cutoff||'10:00');onStatus(result.days[0]?attendanceLabels[result.days[0].status]:'Not scheduled');
    }).catch(e=>{if(active){setError(e instanceof Error?e.message:'Attendance unavailable.');onStatus('Unavailable');}});
    return()=>{active=false;};
  },[departmentId,officerId,onStatus]);
  const save=async()=>{
    if(busy)return;
    setBusy(true);setError('');setMessage('');
    try {
      const result=await staffManagement.setAttendanceTime(departmentId,officerId,cutoff);
      setMessage('Schedule saved. Effective '+result.effectiveDate+'.');
      await load();
    } catch(e){setError(e instanceof Error?e.message:'Unable to save attendance time.');} finally {setBusy(false);}
  };
  return <section className="v19-glass-card staff-personnel-section" aria-label="Officer attendance">
    <div className="staff-personnel-heading"><div><h3>Attendance</h3><p>Pakistan time · Friday off · Verified login check-ins</p></div><span className="staff-attendance-today">{summary?.days[0]?attendanceLabels[summary.days[0].status]:'Not available'}</span></div>
    <div className="staff-attendance-schedule">
      <div><span className="hod-officer-username-label">Today's cutoff</span><strong>{summary?.cutoff||'Not available'}</strong>{summary?.nextCutoff&&<p>Next cutoff: {summary.nextCutoff}</p>}</div>
      <form onSubmit={e=>{e.preventDefault();void save();}}><label htmlFor="staff-cutoff">Set attendance time</label><div className="staff-personnel-actions"><input id="staff-cutoff" type="time" value={cutoff} onChange={e=>setCutoff(e.target.value)} required disabled={busy||!summary}/><button type="submit" className="v19-nav-tab" disabled={busy||!summary}>{busy?'Saving…':'Save schedule'}</button></div></form>
    </div>
    {error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
    {summary&&summary.days.length>0&&<div className="staff-attendance-scroll"><table className="staff-attendance-table"><thead><tr><th>Date</th><th>Cutoff</th><th>Check-in</th><th>Status</th></tr></thead><tbody>{summary.days.map(day=><tr key={day.date}><td>{day.date}</td><td>{day.status==='off'?'—':day.cutoff}</td><td>{day.checkIn||'—'}</td><td><span data-attendance={day.status}>{attendanceLabels[day.status]}</span></td></tr>)}</tbody></table></div>}
    <p>Schedule changes take effect tomorrow. Attendance begins when tracking is enabled; a fresh verified sign-in is required on each working day. Check-in records are not proof of fieldwork.</p>
  </section>;
}
