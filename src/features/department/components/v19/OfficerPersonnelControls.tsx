import { useRef, useState } from 'react';
import { X, ShieldCheck, KeyRound, RefreshCw, Trash2 } from 'lucide-react';
import { staffManagement } from '../../services/staffManagement';
import type { DepartmentOfficer, ResetOfficerCredentialsResult } from '../../services/fieldOperations';
import { OfficerCredentialPanel } from './OfficerCredentialPanel';

type Action='show'|'reset'|'remove';
type Result={username:string;employeeId:string;accessKey:string;recoverable?:boolean;officialEmail?:string};
const labels:Record<Action,string>={show:'Show staff credentials',reset:'Reset access key',remove:'Remove officer'};
interface Props { departmentId:string; officer:DepartmentOfficer; onReset:(officerId:string)=>Promise<ResetOfficerCredentialsResult>; onRemoved:()=>void }
export function OfficerPersonnelControls({departmentId,officer,onReset,onRemoved}:Props) {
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
      if(action==='show'){
        const credentials=await staffManagement.showStaffCredentials(departmentId,officer.user_id);
        setResult({username:credentials.staffUsername,employeeId:credentials.employeeId,officialEmail:credentials.officialEmail,accessKey:'',recoverable:false});
      }else if(action==='reset'){
        const response=await onReset(officer.user_id);
        setResult({username:officer.staff_username||'',employeeId:officer.employee_id||'',accessKey:response.temporaryAccessKey,recoverable:response.recoverable});
      }else{
        await staffManagement.removeOfficer(departmentId,officer.user_id,reason);
        setAction(null);setReason('');setCode('');setResult(null);onRemoved();
      }
    }catch(e){setCode('');setError(e instanceof Error?e.message:'Operation could not be confirmed.');}finally{inflight.current=false;setBusy(false);}
  };
  return <>
    <section className="v19-glass-card staff-personnel-section" aria-label="Login credentials">
      <div className="staff-personnel-heading"><div><h3>Login credentials</h3><span className="hod-officer-username-label">Staff username</span><strong className="hod-officer-full-id">{officer.staff_username||'Not available'}</strong></div>
      <div className="staff-personnel-actions"><button type="button" className="v19-nav-tab" onClick={()=>open('show')}><KeyRound size={16}/> Show staff credentials</button><button type="button" className="v19-nav-tab" onClick={()=>open('reset')}><RefreshCw size={16}/> Reset access key</button></div></div>
      <p>Officers use their issued access key until you reset it. Keys are displayed only when issued or reset. Viewing staff account details or resetting a key requires your HOD authenticator.</p>
      <div className="staff-personnel-danger"><div><strong>Remove officer</strong><p>Revokes departmental access while retaining completed work and audit records. Unfinished assignments must be resolved first.</p></div><button type="button" className="v19-nav-tab staff-remove-btn" onClick={()=>open('remove')}><Trash2 size={16}/> Remove officer</button></div>
    </section>
    {action&&<div className="v19-lightbox-backdrop" role="dialog" aria-modal="true" aria-label={labels[action]} onClick={close}>
      <div className="v19-glass-card hod-officer-reset-dialog staff-credential-dialog" onClick={e=>e.stopPropagation()}>
        <div className="hod-officer-dialog-header"><h3>{labels[action]}</h3><button type="button" className="v19-action-icon-btn" disabled={busy} aria-label="Close personnel dialog" onClick={close}><X size={16}/></button></div>
        {result?<>{<OfficerCredentialPanel username={result.username} employeeId={result.employeeId} accessKey={result.accessKey} recoverable={result.recoverable} officialEmail={result.officialEmail} viewing={action==='show'}/>}{action==='show'&&!result.accessKey&&<div className="staff-key-empty" role="status"><strong>Access key is not recoverable</strong><p>For security, existing access keys cannot be retrieved. If the officer has lost the key, generate a replacement.</p><button type="button" className="v19-nav-tab" onClick={()=>open('reset')}>Reset access key</button></div>}<button type="button" className="v20-landing-btn v20-landing-btn-primary" onClick={close}>Done</button></>:<form className="staff-personnel-form" onSubmit={e=>{e.preventDefault();void confirm();}}>
          <p>{action==='show'?'Verify your identity to view the officer’s account identifiers. Existing access keys cannot be retrieved.':action==='reset'?'Generate a new permanent access key. The previous key and sessions will no longer authorize officer work.':'Permanently revoke access to this department and remove the officer from the active directory. Historical records are preserved.'}</p>
          <p><strong>{officer.display_name}</strong></p>
          {action==='remove'&&<label>Removal reason<textarea value={reason} onChange={e=>setReason(e.target.value)} disabled={busy} required minLength={8} maxLength={500}/></label>}
          <div className="staff-authenticator"><ShieldCheck size={22}/><label htmlFor="hod-personnel-code">HOD authenticator code</label><p>Enter the current six-digit code from your authenticator app.</p><input id="hod-personnel-code" name="hod-totp" className="staff-otp-input" value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,'').slice(0,6))} type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} placeholder="000000" spellCheck={false} autoCapitalize="none" required disabled={busy}/></div>
          {error&&<p role="alert">{error}</p>}
          <div className="hod-officer-dialog-actions"><button type="button" className="v19-nav-tab" disabled={busy} onClick={close}>Cancel</button><button type="submit" className="v20-landing-btn v20-landing-btn-primary" disabled={busy||code.length!==6}>{busy?'Verifying…':action==='reset'?'Generate new access key':labels[action]}</button></div>
        </form>}
      </div>
    </div>}
  </>;
}
