import { supabase } from '../../../lib/supabase';
import { generateOfficerEmployeeId } from './officerProvisioning';
import { verifyStaffAuthenticator } from '../auth/staffMfaVerification';

export type AttendanceStatus = 'present' | 'late' | 'absent' | 'off' | 'pending' | 'inactive';
export interface AttendanceDay { date: string; cutoff: string; checkIn: string | null; status: AttendanceStatus }
export interface AttendanceSummary { cutoff: string | null; nextCutoff: string | null; days: AttendanceDay[] }
export const attendanceLabels: Record<AttendanceStatus,string> = {
  present:'Present', late:'Late', absent:'Absent', off:'Friday · Off', pending:'Pending', inactive:'Inactive',
};
function client() {
  if (!supabase) throw new Error('Connect to the live staff workspace to manage attendance and credentials.');
  return supabase;
}
function safeError(error: {message?: string; code?: string} | null) {
  const message = error?.message || '';
  if (/fresh authenticator/i.test(message)) return new Error('Verify a fresh authenticator code.');
  if (/unfinished work/i.test(message)) return new Error('Reassign or close all unfinished work before removing this officer.');
  if (/reason between/i.test(message)) return new Error('Enter a removal reason of at least 8 characters.');
  if (/only legacy generated/i.test(message)) return new Error('This officer already has a compact ID.');
  if (error?.code === '23505') return new Error('The generated ID conflicts with another account. Try again.');
  if (error?.code === '42501') return new Error('This operation is restricted to authorized staff in your department.');
  return new Error('The staff management service could not confirm this request. Refresh the profile before retrying.');
}
async function rpc(name:string, args:Record<string,unknown>) {
  const {data,error}=await client().rpc(name,args);
  if(error) throw safeError(error);
  return data;
}
export const staffManagement = {
  async verifyHeadAuthenticator(code: string) {
    if (!/^\d{6}$/.test(code)) throw new Error('Enter your six-digit authenticator code.');
    const {data,error}=await client().auth.mfa.listFactors();
    const factor=data?.totp.find(f=>f.status==='verified');
    if(error||!factor) throw new Error('Sign in again with your verified department-head authenticator.');
    await verifyStaffAuthenticator(factor.id,code);
  },
  async recordAttendance(departmentId: string): Promise<{status:string}> {
    const result=await rpc('v31_record_officer_attendance',{p_department:departmentId});
    if(typeof result?.status!=='string') throw new Error('Attendance recording could not be confirmed.');
    return result;
  },
  async attendance(departmentId:string, officerId:string):Promise<AttendanceSummary> {
    const result=await rpc('v31_officer_attendance_summary',{p_department:departmentId,p_target:officerId});
    if(!Array.isArray(result?.days)) throw new Error('Attendance is unavailable.');
    return result;
  },
  async setAttendanceTime(departmentId:string,officerId:string,cutoff:string) {
    if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(cutoff)) throw new Error('Select a valid attendance time.');
    const result=await rpc('v31_set_officer_attendance_time',{p_department:departmentId,p_target:officerId,p_cutoff:cutoff+':00'});
    if(result?.success!==true) throw new Error('Attendance schedule was not confirmed.');
    return result as {success:true;effectiveDate:string};
  },
  async shortenId(departmentId:string,officerId:string) {
    const result=await rpc('v31_shorten_officer_id',{p_department:departmentId,p_target:officerId,p_employee_id:generateOfficerEmployeeId()});
    if(result?.success!==true||typeof result.staffUsername!=='string'||typeof result.employeeId!=='string') throw new Error('Username change could not be confirmed.');
    return result as {success:true;employeeId:string;staffUsername:string};
  },
  async removeOfficer(departmentId:string,officerId:string,reason:string) {
    const result=await rpc('v31_remove_officer',{p_department:departmentId,p_target:officerId,p_reason:reason.trim()});
    if(result?.success!==true||result.status!=='revoked') throw new Error('Officer removal could not be confirmed.');
  },
  async revealKey(departmentId:string,officerId:string):Promise<{available:boolean;temporaryAccessKey?:string;expiresAt?:string}> {
    const {data,error}=await client().functions.invoke('manage-department-officers',{body:{action:'reveal_credentials',departmentId,targetUserId:officerId}});
    if(error||data?.error) throw new Error('Unable to securely retrieve the temporary access key. Verify your authenticator and try again.');
    if(data?.available===false) return {available:false};
    if(data?.available!==true||typeof data.temporaryAccessKey!=='string'||!data.temporaryAccessKey) throw new Error('Temporary key recovery could not be confirmed.');
    return {available:true,temporaryAccessKey:data.temporaryAccessKey,expiresAt:data.expiresAt};
  },
};
