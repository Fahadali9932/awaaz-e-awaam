import { describe,it,expect,beforeEach } from 'vitest';
import { staffPortalScope,staffAuthStorage } from '../lib/supabase';
describe('V56E privileged portal session isolation',()=>{
 beforeEach(()=>{sessionStorage.clear();localStorage.clear();});
 it('separates administrator, staff and citizen routes',()=>{
  expect(staffPortalScope('/admin/login')).toBe('admin');
  expect(staffPortalScope('/admin/requests')).toBe('admin');
  expect(staffPortalScope('/admin-other')).toBeNull();
  expect(staffPortalScope('/department/head/login')).toBe('head');
  expect(staffPortalScope('/department/officer')).toBe('officer');
  expect(staffPortalScope('/department')).toBe('department');
  expect(staffPortalScope('/dashboard')).toBeNull();
 });
 it('keeps admin credentials tab-local and independently namespaced',()=>{
  const admin=staffAuthStorage('admin'),head=staffAuthStorage('head'),officer=staffAuthStorage('officer');
  expect(admin.storage).toBe(sessionStorage);
  expect(admin.storageKey).not.toBe(head.storageKey);
  expect(admin.storageKey).not.toBe(officer.storageKey);
  expect(staffAuthStorage('admin').storageKey).toBe(admin.storageKey);
  expect(admin.detectSessionInUrl).toBe(false);
  expect(localStorage.length).toBe(0);
 });
});
