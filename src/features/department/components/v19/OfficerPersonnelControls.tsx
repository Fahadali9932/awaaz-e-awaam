import { useRef, useState } from 'react';
import { X } from 'lucide-react';
import { staffManagement } from '../../services/staffManagement';
import type { DepartmentOfficer, ResetOfficerCredentialsResult } from '../../services/fieldOperations';
import { OfficerCredentialPanel } from './OfficerCredentialPanel';

type Action='reveal'|'reset'|'shorten'|'remove';
type Result={username:string;employeeId:string;accessKey:string;recoverable?:boolean}|{notice:string};
const labels:Record<Action,string>={reveal:'View access key',reset:'Reset access key',shorten:'Shorten staff username',remove:'Remove officer'};
interface Props { departmentId:string; officer:DepartmentOfficer; onReset:(officerId:string)=>Promise<ResetOfficerCredentialsResult>; onChanged:()=>void; onRemoved:()=>void }
export function OfficerPersonnelControls({departmentId,officer,onReset,onChanged,onRemoved}:Props) {
  const [action,setAction]=useState<Action|null>(null);
  const [code,setCode]=useState('');
  const [reason,setReason]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [result,setResult]=useState<Result|null>(null);
  const inflight=useRef(false);
  const open=(next:Action)=>{setAction(next);setCode('');setReason('');setError('');setResult(null);};
  const close=()=>{if(inflight.current)return;setAction(null);setCode('');setReason('');setError('');setResult(null);};
  const confirm=async()=>{
    if(!action||inflight.current||result)return;
    if(!/^\d{6}$/.test(code)){setError('Enter your six-digit HOD authenticator code.');return;}
    if(action==='remove'&&(reason.trim().length<8||reason.trim().length>500)){setError('Enter a removal reason of 8–500 characters.');return;}
    inflight.current=true;setBusy(true);setError('');
    try{
      await staffManagement.verifyHeadAuthenticator(code);
      setCode('');
      if(action==='reveal'){
        const response=await staffManagement.revealKey(departmentId,officer.user_id);
        setResult(response.available&&response.temporaryAccessKey?{username:officer.staff_username||'',employeeId:officer.employee_id||'',accessKey:response.temporaryAccessKey,recoverable:true}:{notice:'No recoverable unused key exists. A legacy, used or expired key cannot be retrieved. Reset the access key if necessary.'});
      }else if(action==='reset'){
        const response=await onReset(officer.user_id);
        setResult({username:officer.staff_username||'',employeeId:officer.employee_id||'',accessKey:response.temporaryAccessKey,recoverable:response.recoverable});
      }else if(action==='shorten'){
        const response=await staffManagement.shortenId(departmentId,officer.user_id);
        setResult({username:response.staffUsername,employeeId:response.employeeId,accessKey:''});onChanged();
      }else{
        await staffManagement.removeOfficer(departmentId,officer.user_id,reason);
        setAction(null);setReason('');setCode('');setResult(null);onRemoved();
      }
    }catch(e){setCode('');setError(e instanceof Error?e.message:'Operation could not be confirmed.');}finally{inflight.current=false;setBusy(false);}
  };
  return <>
    <section className="v19-glass-card staff-personnel-section" aria-label="Login credentials">
      <div className="staff-personnel-heading"><div><h3>Login credentials</h3><span className="hod-officer-username-label">Staff username</span><strong className="hod-officer-full-id">{officer.staff_username||'Not available'}</strong></div>
      <div className="staff-personnel-actions"><button type="button" className="v19-nav-tab" onClick={()=>open('reveal')}>View access key</button><button type="button" className="v19-nav-tab" onClick={()=>open('reset')}>Reset access key</button>{/^off-[0-9a-f]{32}$/.test(officer.employee_id||'')&&<button type="button" className="v19-nav-tab" onClick={()=>open('shorten')}>Shorten staff username</button>}</div></div>
      <p>All credential operations require a fresh HOD authenticator code. Unused temporary keys issued under the new system can be retrieved for 24 hours, before the officer's first sign-in. Personal passwords and older keys cannot be recovered.</p>
      <div className="staff-personnel-danger"><div><strong>Remove officer</strong><p>Revokes departmental access while retaining completed work, audit and attendance records. Unfinished assignments must be resolved first.</p></div><button type="button" className="v19-nav-tab staff-remove-btn" onClick={()=>open('remove')}>Remove officer</button></div>
    </section>
    {action&&<div className="v19-lightbox-backdrop" role="dialog" aria-modal="true" aria-label={labels[action]} onClick={close}>
      <div className="v19-glass-card hod-officer-reset-dialog" onClick={e=>e.stopPropagation()}>
        <div className="hod-officer-dialog-header"><h3>{labels[action]}</h3><button type="button" className="v19-action-icon-btn" disabled={busy} aria-label="Close personnel dialog" onClick={close}><X size={16}/></button></div>
        {result?<>{'notice' in result?<p role="status">{result.notice}</p>:<OfficerCredentialPanel username={result.username} employeeId={result.employeeId} accessKey={result.accessKey} recoverable={result.recoverable}/>}<button type="button" className="v20-landing-btn v20-landing-btn-primary" onClick={close}>Done</button></>:<form className="staff-personnel-form" onSubmit={e=>{e.preventDefault();void confirm();}}>
          <p>{action==='reveal'?'Reveal the existing unused temporary key without changing it.':action==='reset'?'Generate a new temporary key. This replaces the existing password.':action==='shorten'?'Replace the long legacy employee ID and staff username. The old username stops working; the registered email, password, account and work records stay unchanged.':'Permanently revoke access to this department and remove the officer from the active directory. Historical records are preserved.'}</p>
          <p><strong>{officer.display_name}</strong></p>
          {action==='remove'&&<label>Removal reason<textarea value={reason} onChange={e=>setReason(e.target.value)} disabled={busy} required minLength={8} maxLength={500}/></label>}
          <label>HOD authenticator code<input value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,'').slice(0,6))} type="password" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required disabled={busy}/></label>
          {error&&<p role="alert">{error}</p>}
          <div className="hod-officer-dialog-actions"><button type="button" className="v19-nav-tab" disabled={busy} onClick={close}>Cancel</button><button type="submit" className="v20-landing-btn v20-landing-btn-primary" disabled={busy}>{busy?'Verifying…':action==='reset'?'Generate new access key':labels[action]}</button></div>
        </form>}
      </div>
    </div>}
  </>;
}
