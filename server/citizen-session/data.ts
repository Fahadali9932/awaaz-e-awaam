import { privateResponseHeaders, readSessionCookie, isTrustedMutation, clearSessionCookie } from './security';
import type { ActiveCitizenSession, CitizenSessionService } from './service';
import { fetchWithoutRedirects } from '../fetch-without-redirects';

const ROOT = '/api/citizen/data';
const BACKEND = 'https://jvbulmmdwovtgaxojxhn.supabase.co';
// Fixed projection shared with the current complaint mapper. Never select
// guest tracking/claim hashes, private content or arbitrary client columns.
export const CITIZEN_COMPLAINT_COLUMNS = 'id,citizen_id,reference_number,incident_district,incident_locality,incident_public_location,title,description,sanitized_description,generated_heading,factual_summary,redaction_flags,redaction_needs_review,detected_language,status,assigned_department_id,assigned_department_ids,predicted_department_id,prediction_confidence,is_multilabel,has_hazard,created_at,updated_at,is_demonstration,manual_priority,manual_priority_reason,manual_priority_by,manual_priority_at,complaint_timeline_events(*)';
const MAX_FORM = 1200000;
const HASH = /^[a-fA-F0-9]{64}$/;
const REFERENCE = /^[A-Za-z0-9-]{1,80}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function response(body: unknown, status = 200, cookie?: string): Response {
  const headers = privateResponseHeaders();
  headers.set('Content-Type','application/json; charset=utf-8');
  if (cookie) headers.set('Set-Cookie',cookie);
  return new Response(JSON.stringify(body),{ status,headers });
}
async function limitedBody(request: Request, limit: number): Promise<Uint8Array<ArrayBuffer>> {
  if (!request.body) throw new Error('Missing body');
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > limit) { await reader.cancel(); throw new Error('Body too large'); }
      chunks.push(chunk.value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk,offset); offset += chunk.byteLength; }
  return bytes;
}
async function readObject(request: Request): Promise<Record<string,unknown>> {
  if (request.headers.get('Content-Type')?.split(';')[0].trim() !== 'application/json') throw new Error('Invalid body');
  const value: unknown = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await limitedBody(request,8192)));
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid body');
  return value as Record<string,unknown>;
}
type Upstream = (path: string, token: string | undefined, init?: RequestInit) => Promise<Response>;

export function createCitizenUpstream(publishableKey: string, fetcher: typeof fetch = fetch): Upstream {
  if (!publishableKey.startsWith('sb_publishable_')) {
    try {
      const claim = JSON.parse(atob(publishableKey.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
      if (claim.role !== 'anon') throw new Error('Not anon');
    } catch { throw new Error('Only public Supabase keys are allowed'); }
  }
  return async (path,token,init={}) => {
    if (!path.startsWith('/rest/v1/') && !path.startsWith('/functions/v1/') && !path.startsWith('/storage/v1/object/sign/department-work-proof-private/')) throw new Error('Invalid upstream route');
    const headers = new Headers(init.headers);
    headers.set('apikey',publishableKey);
    if (token) headers.set('Authorization','Bearer ' + token);
    else if (!publishableKey.startsWith('sb_publishable_')) headers.set('Authorization','Bearer ' + publishableKey);
    return fetchWithoutRedirects(fetcher,BACKEND + path, {...init,headers,cache:'no-store',signal:AbortSignal.timeout(25000)});
  };
}

export function createCitizenDataHandler(service: CitizenSessionService, upstream: Upstream, origin: string) {
  return async (request: Request): Promise<Response> => {
    const url = new URL(request.url);
    const method = request.method;
    if (url.origin !== origin || (method !== 'GET' && !isTrustedMutation(request,origin))) return response({error:'Invalid request origin'},403);
    const route = url.pathname;
    const known = (method === 'GET' && [ROOT+'/complaints',ROOT+'/complaint'].includes(route)) ||
      (method === 'POST' && [ROOT+'/submit',ROOT+'/track',ROOT+'/claim'].includes(route));
    if (!known) return response({error:'Not found'},404);
    const identifier = readSessionCookie(request.headers.get('Cookie'));
    try {
      // Public tracking and guest submission deliberately do not inherit any
      // staff browser token. Invalid citizen cookies never downgrade silently.
      const active: ActiveCitizenSession | null = identifier ? await service.authenticate(identifier, method === 'POST') : null;
      if (identifier && !active) return response({error:'Session expired',code:'AUTHENTICATION_REQUIRED'},401,clearSessionCookie());
      const requiresUser = route !== ROOT+'/track' && route !== ROOT+'/submit';
      if (requiresUser && !active) return response({error:'Sign in required',code:'AUTHENTICATION_REQUIRED'},401);
      const token = active?.tokens.accessToken;
      let result: Response;
      if (route === ROOT+'/complaints' || route === ROOT+'/complaint') {
        const query = new URLSearchParams({select:CITIZEN_COMPLAINT_COLUMNS,citizen_id:'eq.'+active!.citizen.id,order:'created_at.desc',limit:'200'});
        if (route === ROOT+'/complaint') {
          const reference = url.searchParams.get('reference')?.trim() ?? '';
          if (!REFERENCE.test(reference)) return response({error:'Invalid reference'},400);
          if (UUID.test(reference)) query.set('or','(reference_number.eq.'+reference.toUpperCase()+',id.eq.'+reference+')');
          else query.set('reference_number','eq.'+reference.toUpperCase());
          query.set('limit','1');
        }
        result = await upstream('/rest/v1/complaints?'+query.toString(),token);
      } else if (route === ROOT+'/submit') {
        const expected = request.headers.get('X-Awaaz-Expected-Citizen');
        if (expected !== (active?.citizen.id ?? 'guest')) return response({error:'Session identity changed. Verify the active account before submitting.',code:'AUTHENTICATION_REQUIRED'},401);
        const contentType = request.headers.get('Content-Type') ?? '';
        if (!contentType.toLowerCase().startsWith('multipart/form-data;')) return response({error:'Invalid submission'},400);
        let bytes: Uint8Array<ArrayBuffer>;
        try { bytes = await limitedBody(request,MAX_FORM); } catch { return response({error:'Invalid or oversized submission',code:'INVALID_COMPLAINT_PAYLOAD'},413); }
        // The existing Edge Function performs photo, location, classification,
        // guest and citizen validation. Preserve the original multipart body.
        result = await upstream('/functions/v1/submit-classified-complaint',token,{method:'POST',headers:{'Content-Type':contentType},body:bytes});
      } else {
        let body: Record<string,unknown>;
        try { body = await readObject(request); } catch { return response({error:'Invalid request'},400); }
        const track = route === ROOT+'/track';
        const hash = body[track?'trackingHash':'claimHash'];
        if (typeof hash !== 'string' || !HASH.test(hash)) return response({error:'Invalid tracking or claim details'},400);
        const ref = body.reference;
        if (!track && (typeof ref !== 'string' || !REFERENCE.test(ref))) return response({error:'Invalid reference'},400);
        const rpc = track ? 'get_guest_complaint_status' : 'claim_guest_complaint';
        const payload = track ? {p_tracking_hash:hash.toLowerCase()} : {p_reference_number:String(ref).toUpperCase(),p_claim_code_hash:hash.toLowerCase()};
        result = await upstream('/rest/v1/rpc/'+rpc,token,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      }
      let data: unknown;
      try { data = await result.json(); } catch { return response({error:'Service unavailable'},502); }
      if (!result.ok) {
        // Preserve only stable, safe Edge Function error codes used by the UI.
        const code = typeof data === 'object' && data && 'code' in data && typeof data.code === 'string' ? data.code : undefined;
        return response({error:'Request could not be completed',...(code && /^[A-Z_]{1,60}$/.test(code) ? {code} : {})},result.status);
      }
      return response(data);
    } catch {
      return response({error:'Citizen service temporarily unavailable'},503);
    }
  };
}
