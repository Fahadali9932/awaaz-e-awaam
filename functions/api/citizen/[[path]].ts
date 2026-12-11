import { handleCitizenRequest, type CitizenRuntime } from '../../../server/citizen-session/runtime';

// Cloudflare Pages Function, restricted to /api/citizen/*.
// No dependencies on staff routes or their browser Supabase client.
export function onRequest(context: { request: Request; env: CitizenRuntime; waitUntil?: (work:Promise<unknown>)=>void }): Promise<Response> {
  return handleCitizenRequest(context.request,context.env,context.waitUntil ? work=>context.waitUntil!(work) : undefined);
}
