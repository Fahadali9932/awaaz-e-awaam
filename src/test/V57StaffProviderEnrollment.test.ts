// @vitest-environment node
import {describe,it,expect,vi} from 'vitest';
import {SupabaseStaffProvider,StaffProviderUnavailable,StaffProviderRateLimited} from '../../server/staff-session/provider';
import {StaffSessionDenied} from '../../server/staff-session/core';

const userId='123e4567-e89b-42d3-a456-426614174000';
const factorId='223e4567-e89b-42d3-a456-426614174000';
const anonKey='header.'+Buffer.from(JSON.stringify({role:'anon'})).toString('base64url')+'.signature';
const accessToken='header.'+Buffer.from(JSON.stringify({sub:userId,exp:Math.floor(Date.now()/1000)+3600,aal:'aal1'})).toString('base64url')+'.signature';
const svg='<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>';
const user=(factors:unknown[])=>new Response(JSON.stringify({id:userId,email:'head@example.invalid',email_confirmed_at:'2026-01-01T00:00:00Z',factors}),{status:200});
const factor=(id:string,status:string,factor_type='totp')=>({id,status,factor_type,friendly_name:'Awaaz-e-Awam'});
function makeProvider(handler:(path:string,init:RequestInit)=>Response|Promise<Response>){
 const calls:Array<{path:string;init:RequestInit}>=[];
 const fetcher=vi.fn(async(input:RequestInfo|URL,init:RequestInit={})=>{
  const path=new URL(String(input)).pathname;calls.push({path,init});return handler(path,init);
 }) as unknown as typeof fetch;
 return {provider:new SupabaseStaffProvider('https://jvbulmmdwovtgaxojxhn.supabase.co',anonKey,fetcher),calls};
}
describe('V57 staff provider TOTP enrollment recovery',()=>{
 it('preserves verified authenticators and never deletes or replaces them',async()=>{
  const f=makeProvider(path=>path==='/auth/v1/user'?user([factor(factorId,'verified')]):new Response(null,{status:404}));
  const listed=await f.provider.factors(accessToken);
  expect(listed.totp).toHaveLength(1);
  await expect(f.provider.enroll(accessToken)).rejects.toBeInstanceOf(StaffSessionDenied);
  expect(f.calls.map(x=>x.path)).toEqual(['/auth/v1/user','/auth/v1/user']);
  expect(f.calls.some(x=>x.init.method==='DELETE'||x.init.method==='POST')).toBe(false);
 });
 it('removes only abandoned unverified TOTP and creates a fresh renderable QR enrollment',async()=>{
  const f=makeProvider((path,init)=>{
   if(path==='/auth/v1/user')return user([factor(factorId,'unverified'),factor('323e4567-e89b-42d3-a456-426614174000','unverified','phone')]);
   if(path==='/auth/v1/factors/'+factorId&&init.method==='DELETE')return new Response(null,{status:204});
   if(path==='/auth/v1/factors'&&init.method==='POST')return Response.json({id:'423e4567-e89b-42d3-a456-426614174000',totp:{qr_code:svg,secret:'synthetic-test-secret',uri:'otpauth://totp/test'}});
   return new Response(JSON.stringify({message:'unexpected request'}),{status:404});
  });
  const result=await f.provider.enroll(accessToken);
  expect(result.id).toBe('423e4567-e89b-42d3-a456-426614174000');
  expect(result.totp.qr_code).toBe('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg));
  expect(result.totp.secret).toBe('synthetic-test-secret');
  expect(f.calls.map(x=>[x.path,x.init.method??'GET'])).toEqual([
   ['/auth/v1/user','GET'],['/auth/v1/factors/'+factorId,'DELETE'],['/auth/v1/factors','POST']
  ]);
  for(const call of f.calls)expect(new Headers(call.init.headers).get('Authorization')).toBe('Bearer '+accessToken);
 });
 it('keeps verified factors untouched even when stale unverified factors also exist',async()=>{
  const f=makeProvider((path,init)=>{
   if(path==='/auth/v1/user')return user([factor(factorId,'verified'),factor('323e4567-e89b-42d3-a456-426614174000','unverified')]);
   return new Response(null,{status:404});
  });
  await expect(f.provider.enroll(accessToken)).rejects.toBeInstanceOf(StaffSessionDenied);
  expect(f.calls.map(x=>x.path)).toEqual(['/auth/v1/user']);
 });
 it('fails closed when abandoned-factor cleanup is not authorized',async()=>{
  const f=makeProvider((path,init)=>{
   if(path==='/auth/v1/user')return user([factor(factorId,'unverified')]);
   if(path==='/auth/v1/factors/'+factorId)return new Response('{}',{status:401});
   return new Response('{}',{status:500});
  });
  await expect(f.provider.enroll(accessToken)).rejects.toBeInstanceOf(StaffSessionDenied);
  expect(f.calls.some(x=>x.path==='/auth/v1/factors'&&x.init.method==='POST')).toBe(false);
 });
 it('treats an upstream factor conflict as a recoverable provider failure, not invalid credentials',async()=>{
  const f=makeProvider((path,init)=>{
   if(path==='/auth/v1/user')return user([]);
   if(path==='/auth/v1/factors'&&init.method==='POST')return Response.json({code:422,message:'mfa_factor_name_conflict'},{status:422});
   return new Response('{}',{status:404});
  });
  await expect(f.provider.enroll(accessToken)).rejects.toBeInstanceOf(StaffProviderUnavailable);
 });
 it('normalizes Supabase SVG data URIs with unescaped and percent-encoded payloads',async()=>{
  const svg='<svg xmlns="http://www.w3.org/2000/svg"><path fill="#fff"/></svg>';
  const inputs=[
   'data:image/svg+xml;utf8,'+svg,
   'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg),
  ];
  for(const qr of inputs){
   const f=makeProvider((path,init)=>{
    if(path==='/auth/v1/user')return user([]);
    if(path==='/auth/v1/factors'&&init.method==='POST')return Response.json({id:'523e4567-e89b-42d3-a456-426614174000',totp:{qr_code:qr,secret:'synthetic-test-secret',uri:'otpauth://totp/test'}});
    return new Response('{}',{status:404});
   });
   const result=await f.provider.enroll(accessToken);
   expect(result.totp.qr_code).toBe('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg));
  }
 });
 it('normalizes raw XML SVG QR payloads with a doctype',async()=>{
  const xml='<?xml version="1.0" encoding="UTF-8"?>\\n<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">\\n'+svg;
  const f=makeProvider((path,init)=>{
   if(path==='/auth/v1/user')return user([]);
   if(path==='/auth/v1/factors'&&init.method==='POST')return Response.json({id:'823e4567-e89b-42d3-a456-426614174000',totp:{qr_code:xml,secret:'synthetic-test-secret',uri:'otpauth://totp/test'}});
   return new Response('{}',{status:404});
  });
  const result=await f.provider.enroll(accessToken);
  expect(result.totp.qr_code).toBe('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(xml));
 });
 it('normalizes bare base64 SVG QR payloads returned by GoTrue',async()=>{
  const encoded=Buffer.from(svg).toString('base64');
  const f=makeProvider((path,init)=>{
   if(path==='/auth/v1/user')return user([]);
   if(path==='/auth/v1/factors'&&init.method==='POST')return Response.json({id:'723e4567-e89b-42d3-a456-426614174000',totp:{qr_code:encoded,secret:'synthetic-test-secret',uri:'otpauth://totp/test'}});
   return new Response('{}',{status:404});
  });
  const result=await f.provider.enroll(accessToken);
  expect(result.totp.qr_code).toBe('data:image/svg+xml;base64,'+encoded);
 });
 it('rejects an unsupported QR payload instead of returning a broken image source',async()=>{
  const f=makeProvider((path,init)=>{
   if(path==='/auth/v1/user')return user([]);
   if(path==='/auth/v1/factors'&&init.method==='POST')return Response.json({id:'623e4567-e89b-42d3-a456-426614174000',totp:{qr_code:'not-an-image',secret:'synthetic-test-secret',uri:'otpauth://totp/test'}});
   return new Response('{}',{status:404});
  });
  await expect(f.provider.enroll(accessToken)).rejects.toBeInstanceOf(StaffProviderUnavailable);
 });
 it('preserves explicit rate-limit semantics during enrollment cleanup',async()=>{
  const f=makeProvider((path,init)=>{
   if(path==='/auth/v1/user')return user([factor(factorId,'unverified')]);
   if(path==='/auth/v1/factors/'+factorId)return new Response('{}',{status:429});
   return new Response('{}',{status:500});
  });
  await expect(f.provider.enroll(accessToken)).rejects.toBeInstanceOf(StaffProviderRateLimited);
  expect(f.calls.some(x=>x.path==='/auth/v1/factors'&&x.init.method==='POST')).toBe(false);
 });
});
