// @vitest-environment node
import { describe,it,expect } from 'vitest';
import { staffProxyRoute } from '../../server/staff-session/proxy';
import type { StaffScope } from '../../server/staff-session/core';
const head:StaffScope={role:'head',department:'kmc'},officer:StaffScope={role:'officer',department:'kmc'},admin:StaffScope={role:'admin',department:null};
describe('staff proxy explicit operation boundaries',()=>{
 it('never forwards Auth endpoints, raw private citizen tables, traversal or the credential exchange',()=>{
  for(const path of ['/auth/v1/token','/rest/v1/complaint_citizen_private','/rest/v1/../profiles','/rest/v1/%2e%2e/profiles','/functions/v1/staff-credential-exchange','/functions/v1/run009-runtime-check'])expect(staffProxyRoute(path,'POST',head)).toBeNull();
 });
 it('limits admin and HOD operations and preserves staff work',()=>{
  expect(staffProxyRoute('/rest/v1/rpc/v37_assign_unclassified','POST',head)).toBeNull();
  expect(staffProxyRoute('/rest/v1/rpc/v37_assign_unclassified','POST',admin)).not.toBeNull();
  expect(staffProxyRoute('/functions/v1/manage-department-officers','POST',officer)).toBeNull();
  expect(staffProxyRoute('/functions/v1/manage-department-officers','POST',head)).not.toBeNull();
  expect(staffProxyRoute('/functions/v1/upload-department-work-proof','POST',officer)).not.toBeNull();
 });
 it('blocks arbitrary writes and public storage buckets',()=>{
  expect(staffProxyRoute('/rest/v1/profiles','PATCH',head)).toBeNull();
  expect(staffProxyRoute('/rest/v1/complaints','DELETE',admin)).toBeNull();
  expect(staffProxyRoute('/storage/v1/object/public/example','POST',officer)).toBeNull();
  expect(staffProxyRoute('/storage/v1/object/sign/department-work-proof-private/order/proof.jpg','POST',officer)).not.toBeNull();
 });
});
