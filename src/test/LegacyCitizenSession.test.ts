import { describe, it, expect, vi } from 'vitest';
import { retireLegacyCitizenSession, LEGACY_AUTH_KEY } from '../lib/legacyCitizenSession';
import { isStaffPortalPath } from '../lib/portalSessionBoundary';
const origin='https://jvbulmmdwovtgaxojxhn.supabase.co';
const citizen='00000000-0000-4000-8000-000000000001';
const staff='00000000-0000-4000-8000-000000000002';
const legacy=(id:string,token:string)=>JSON.stringify({access_token:token,user:{id}});
function fixture(role:string,id=citizen){
  let raw:string|null=legacy(id,'test-access');
  const storage={getItem:vi.fn(()=>raw),removeItem:vi.fn(()=>{raw=null;})};
  const fetcher=vi.fn(async(input:RequestInfo|URL,init?:RequestInit)=>{
    const url=new URL(String(input));
    if(url.pathname==='/auth/v1/user')return Response.json({id});
    if(url.pathname==='/rest/v1/profiles')return Response.json([{role}]);
    if(url.pathname==='/auth/v1/logout') {
      expect(url.searchParams.get('scope')).toBe('local');
      expect((init?.headers as Record<string,string>).Authorization).toBe('Bearer test-access');
      return new Response(null,{status:204});
    }
    throw new Error('Unexpected endpoint');
  });
  return {storage,fetcher,options:{storage,origin,anonKey:'public-test-key',fetcher},replace:(next:string)=>{raw=next;},value:()=>raw};
}
describe('Citizen and staff authentication separation',()=>{
  it('recognizes staff routes without classifying citizen paths as staff',()=>{
    for(const path of ['/department','/department/head/login','/department/officer','/admin/login'])expect(isStaffPortalPath(path)).toBe(true);
    for(const path of ['/','/login','/dashboard','/register','/departmental-information','/administrator'])expect(isStaffPortalPath(path)).toBe(false);
  });
  it('revokes only the exact legacy citizen session and clears that record',async()=>{
    const f=fixture('citizen');
    expect(await retireLegacyCitizenSession(f.options)).toBe('retired');
    expect(f.storage.removeItem).toHaveBeenCalledWith(LEGACY_AUTH_KEY);
    expect(f.value()).toBeNull();
    expect(f.fetcher).toHaveBeenCalledTimes(3);
  });
  it('never removes or revokes a verified staff session',async()=>{
    const f=fixture('department_staff',staff);
    expect(await retireLegacyCitizenSession({...f.options,verifiedCitizenId:citizen})).toBe('preserved');
    expect(f.storage.removeItem).not.toHaveBeenCalled();
    expect(f.fetcher).toHaveBeenCalledTimes(2);
  });
  it('preserves a replacement session written while migration is running',async()=>{
    const f=fixture('citizen');
    f.fetcher.mockImplementationOnce(async()=>{f.replace(legacy(staff,'new-staff-token'));return Response.json({id:citizen});});
    expect(await retireLegacyCitizenSession(f.options)).toBe('preserved');
    expect(f.storage.removeItem).not.toHaveBeenCalled();
    expect(f.value()).toContain('new-staff-token');
  });
  it('only clears an expired record when a freshly verified citizen has the same id',async()=>{
    const f=fixture('citizen');
    f.fetcher.mockResolvedValueOnce(new Response(null,{status:401}));
    expect(await retireLegacyCitizenSession(f.options)).toBe('preserved');
    f.fetcher.mockResolvedValueOnce(new Response(null,{status:401}));
    expect(await retireLegacyCitizenSession({...f.options,verifiedCitizenId:staff})).toBe('preserved');
    f.fetcher.mockResolvedValueOnce(new Response(null,{status:401}));
    expect(await retireLegacyCitizenSession({...f.options,verifiedCitizenId:citizen})).toBe('retired-local-only');
    expect(f.storage.removeItem).toHaveBeenCalledTimes(1);
  });
});
