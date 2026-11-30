// @vitest-environment node
import {describe,it,expect,vi} from 'vitest';
import {createBotVerifier} from '../../server/citizen-session/bot';
describe('Citizen bot challenge enforcement',()=>{
  const request=(token?:string)=>new Request('https://citizen.example.invalid/api/citizen/session/login',{headers:token?{'X-Awaaz-Bot-Token':token}:{}});
  it('denies absent and oversized tokens without contacting Siteverify',async()=>{
    const fetcher=vi.fn<typeof fetch>();
    const verify=createBotVerifier('test-secret','citizen.example.invalid',fetcher);
    expect(await verify(request(),'login')).toBe(false);
    expect(await verify(request('x'.repeat(2049)),'login')).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it('requires success, exact hostname and operation',async()=>{
    const fetcher=vi.fn<typeof fetch>();
    const verify=createBotVerifier('test-secret','citizen.example.invalid',fetcher);
    for(const payload of [{success:false},{success:true,hostname:'other.invalid',action:'login'},{success:true,hostname:'citizen.example.invalid',action:'register'}]){
      fetcher.mockResolvedValueOnce(Response.json(payload));
      expect(await verify(request('challenge'),'login')).toBe(false);
    }
    fetcher.mockResolvedValueOnce(Response.json({success:true,hostname:'citizen.example.invalid',action:'login'}));
    expect(await verify(request('challenge'),'login')).toBe(true);
    fetcher.mockRejectedValueOnce(new Error('network'));
    expect(await verify(request('challenge'),'login')).toBe(false);
  });
});
