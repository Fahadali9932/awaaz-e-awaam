// @vitest-environment jsdom
import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const m=vi.hoisted(()=>({
 current:vi.fn(), factors:vi.fn(), serverEnroll:vi.fn(), challenge:vi.fn(), verify:vi.fn(), signIn:vi.fn(), signOutStaff:vi.fn(),
 getCurrentStaffSession:vi.fn(), checkCurrentStaffAccess:vi.fn(),
 getUser:vi.fn(), getSession:vi.fn(), assurance:vi.fn(), listFactors:vi.fn(), enroll:vi.fn(),
 getMyRole:vi.fn(), from:vi.fn(), signOut:vi.fn(),
}));
vi.mock('../lib/staffSessionApi',()=>({
 staffCookieSessionsEnabled:true,initialStaffCookieRole:'head',
 staffSessionApi:{current:m.current,factors:m.factors,enroll:m.serverEnroll,challenge:m.challenge,verify:m.verify},
 StaffApiError:class extends Error { constructor(message:string,public status:number){super(message);} },
}));
vi.mock('../lib/supabase',()=>({
 isSupabaseConfigured:()=>true,
 supabase:{from:m.from,auth:{getUser:m.getUser,getSession:m.getSession,signOut:m.signOut,
 mfa:{getAuthenticatorAssuranceLevel:m.assurance,listFactors:m.listFactors,enroll:m.enroll}}},
}));
vi.mock('../services/staffAuthService',()=>({staffAuthService:{
 signInDepartmentStaffWithUsername:m.signIn,signOutStaff:m.signOutStaff,
 getCurrentStaffSession:m.getCurrentStaffSession,checkCurrentStaffAccess:m.checkCurrentStaffAccess,
}}));
vi.mock('../features/department/services/fieldOperations',()=>({fieldOperations:{getMyRole:m.getMyRole}}));
import { DepartmentAuthProvider,useDepartmentAuth } from '../context/DepartmentAuthContext';
import { prepareStaffMfa,enrollStaffAuthenticator,StaffPortalRoleMismatch } from '../features/department/auth/staffMfaPreparation';
import { verifyStaffAuthenticator,StaffMfaSessionExpired } from '../features/department/auth/staffMfaVerification';

const staff={userId:'fixture-head',departmentId:'kmc',email:'head@example.invalid',fullName:'Head',authenticatedAt:'2026-01-01'};
const pending={id:staff.userId,department:'kmc',role:'head',aal:'aal1',ready:false,mustChangePassword:false};
const ready={...pending,aal:'aal2',ready:true};
const wrapper=({children}:{children:React.ReactNode})=><DepartmentAuthProvider>{children}</DepartmentAuthProvider>;
describe('HOD cookie authentication round trips',()=>{
 beforeEach(()=>{
  vi.resetAllMocks();sessionStorage.clear();localStorage.clear();
  m.getCurrentStaffSession.mockReturnValue(staff);
  m.checkCurrentStaffAccess.mockReturnValue({authorized:true});
  m.signIn.mockResolvedValue({success:true,status:'approved',session:staff});
  m.current.mockResolvedValue(pending);
  m.factors.mockResolvedValue({all:[],totp:[],phone:[],webauthn:[]});
  m.listFactors.mockResolvedValue({data:{totp:[]},error:null});
  m.signOut.mockResolvedValue({error:null});
  m.challenge.mockResolvedValue({id:'fixture-challenge'});
  m.verify.mockResolvedValue(ready);
 });
 it('reads the fresh scoped view once after credentials and keeps AAL1 pending',async()=>{
  const {result}=renderHook(()=>useDepartmentAuth(),{wrapper});
  await act(async()=>{expect(await result.current.signInWithCredentials('head','fixture-password','kmc')).toMatchObject({success:false,status:'mfa_required'});});
  expect(result.current.isAuthenticated).toBe(false);
  expect(m.current).toHaveBeenCalledTimes(1);
  expect(m.from).not.toHaveBeenCalled();expect(m.assurance).not.toHaveBeenCalled();
  await act(async()=>{expect(await result.current.completeMfaSignIn()).toMatchObject({success:false});});
  expect(result.current.isAuthenticated).toBe(false);
  m.current.mockResolvedValue(ready);
  await act(async()=>{expect(await result.current.completeMfaSignIn()).toEqual({success:true});});
  await waitFor(()=>expect(result.current.isAuthenticated).toBe(true));
  expect(m.from).not.toHaveBeenCalled();expect(m.getUser).not.toHaveBeenCalled();expect(m.assurance).not.toHaveBeenCalled();
 });
 it.each([null,{...pending,id:'different'},{...pending,department:'kwsc'},{...pending,role:'officer'}])('rejects invalid gateway scope %j',async(active)=>{
  m.current.mockResolvedValue(active);
  const {result}=renderHook(()=>useDepartmentAuth(),{wrapper});
  await act(async()=>{expect(await result.current.signInWithCredentials('head','fixture-password','kmc')).toMatchObject({success:false,status:'unavailable'});});
  expect(result.current.isAuthenticated).toBe(false);expect(m.signOut).toHaveBeenCalled();expect(m.from).not.toHaveBeenCalled();
 });
 it('prepares and enrolls via one scoped read each, preserving explicit enrollment and factor checks',async()=>{
  expect(await prepareStaffMfa('kmc','head')).toEqual({stage:'setup'});
  expect(m.current).toHaveBeenCalledTimes(1);expect(m.serverEnroll).not.toHaveBeenCalled();
  m.serverEnroll.mockResolvedValue({id:'new-factor',type:'totp',totp:{qr_code:'data:image/svg+xml;utf8,'+"<svg xmlns=\"http://www.w3.org/2000/svg\"><path d=\"M0 0\"/></svg>" ,secret:'never-return'}});
  expect(await enrollStaffAuthenticator('kmc','head')).toEqual({stage:'enroll',factorId:'new-factor',qr:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent("<svg xmlns=\"http://www.w3.org/2000/svg\"><path d=\"M0 0\"/></svg>")});
  expect(m.current).toHaveBeenCalledTimes(2);expect(m.getUser).not.toHaveBeenCalled();expect(m.getMyRole).not.toHaveBeenCalled();
  m.factors.mockResolvedValue({all:[{id:'existing',status:'verified'}],totp:[{id:'existing',status:'verified'}],phone:[],webauthn:[]});
  expect(await enrollStaffAuthenticator('kmc','head')).toEqual({stage:'challenge',factorId:'existing'});
  expect(m.serverEnroll).toHaveBeenCalledTimes(1);expect(m.listFactors).not.toHaveBeenCalled();
 });
 it('never lists factors for a stale identity or wrong department',async()=>{
  m.current.mockResolvedValue({...pending,id:'other'});
  await expect(prepareStaffMfa('kmc','head')).rejects.toBeInstanceOf(StaffPortalRoleMismatch);
  m.current.mockResolvedValue({...pending,department:'kwsc'});
  await expect(prepareStaffMfa('kmc','head')).rejects.toBeInstanceOf(StaffPortalRoleMismatch);
  expect(m.factors).not.toHaveBeenCalled();expect(m.listFactors).not.toHaveBeenCalled();
 });
 it('uses one fresh scoped read and the verified rotation response for MFA',async()=>{
  await verifyStaffAuthenticator('fixture-factor','123456');
  expect(m.current).toHaveBeenCalledTimes(1);
  expect(m.challenge).toHaveBeenCalledWith('fixture-factor');
  expect(m.verify).toHaveBeenCalledWith('fixture-factor','fixture-challenge','123456');
  expect(m.getSession).not.toHaveBeenCalled();expect(m.getUser).not.toHaveBeenCalled();
 });
 it('rejects invalid MFA results and expired pending identity',async()=>{
  m.verify.mockResolvedValue(pending);
  await expect(verifyStaffAuthenticator('fixture-factor','123456')).rejects.toBeInstanceOf(StaffMfaSessionExpired);
  m.current.mockResolvedValue(null);m.challenge.mockClear();
  await expect(verifyStaffAuthenticator('fixture-factor','123456')).rejects.toBeInstanceOf(StaffMfaSessionExpired);
  expect(m.challenge).not.toHaveBeenCalled();
 });
});
