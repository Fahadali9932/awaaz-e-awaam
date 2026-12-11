import { describe,it,expect,vi } from 'vitest';
import { screenNewPassword } from '../../server/citizen-session/password-screen';
describe('V58 password range screening',()=>{
 const password='password'; // public documentation example, not a real credential
 const suffix='1E4C9B93F3F0682250B6CF8331B7EE68FD8';
 it('sends only the SHA-1 prefix and rejects a compromised match',async()=>{
  const f=vi.fn(async(input:RequestInfo|URL,init?:RequestInit)=>{expect(input).toBe('https://api.pwnedpasswords.com/range/5BAA6');expect(new Headers(init?.headers).get('Add-Padding')).toBe('true');expect(init?.body).toBeUndefined();return new Response(suffix+':42');});
  expect(await screenNewPassword(password,f as typeof fetch)).toBe('compromised');
 });
 it('ignores zero-count padding',async()=>{expect(await screenNewPassword(password,async()=>new Response(suffix+':0'))).toBe('allowed');});
 it('fails closed on malformed or unavailable responses',async()=>{expect(await screenNewPassword(password,async()=>new Response('bad'))).toBe('unavailable');expect(await screenNewPassword(password,async()=>new Response('',{status:503}))).toBe('unavailable');});
});
