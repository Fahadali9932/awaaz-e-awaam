// Legacy migration only. Never import old citizen tokens into the new session
// service, and never clear a shared browser record just because it exists.
const APPROVED_ORIGIN='https://jvbulmmdwovtgaxojxhn.supabase.co';
export const LEGACY_AUTH_KEY='sb-jvbulmmdwovtgaxojxhn-auth-token';
type StorageAccess=Pick<Storage,'getItem'|'removeItem'>;
type Options={storage:StorageAccess;origin:string;anonKey:string;fetcher?:typeof fetch;verifiedCitizenId?:string};
export type Retirement='absent'|'preserved'|'retired'|'retired-local-only'|'unavailable';

export async function retireLegacyCitizenSession(options:Options):Promise<Retirement> {
  if(options.origin!==APPROVED_ORIGIN||!options.anonKey)return 'unavailable';
  const fetcher=options.fetcher??fetch;
  let raw:string|null;
  try { raw=options.storage.getItem(LEGACY_AUTH_KEY); } catch { return 'unavailable'; }
  if(!raw)return 'absent';
  let accessToken:string,userId:string|undefined;
  try {
    const stored=JSON.parse(raw);
    if(typeof stored.access_token!=='string'||!stored.access_token)return 'preserved';
    accessToken=stored.access_token;
    userId=typeof stored.user?.id==='string'?stored.user.id:undefined;
  }catch{return 'preserved';}
  const headers={'apikey':options.anonKey,Authorization:'Bearer '+accessToken};
  const call=(path:string,method='GET')=>fetcher(options.origin+path,{method,headers,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
  const remove=(result:Retirement):Retirement=>{
    try {
      // If another tab switched the shared session, preserve its new record.
      if(options.storage.getItem(LEGACY_AUTH_KEY)!==raw)return 'preserved';
      options.storage.removeItem(LEGACY_AUTH_KEY);
      return result;
    }catch{return 'unavailable';}
  };
  try {
    const auth=await call('/auth/v1/user');
    if(!auth.ok) {
      // A stale access token cannot establish its role. Only after a new,
      // independently verified citizen login may its matching cached identity
      // be removed locally. Never claim provider revocation in this case.
      if([401,403].includes(auth.status)&&userId&&options.verifiedCitizenId===userId)return remove('retired-local-only');
      return 'preserved';
    }
    const user=await auth.json() as {id?:unknown};
    if(typeof user.id!=='string'||!/^[0-9a-f-]{36}$/i.test(user.id))return 'preserved';
    const params=new URLSearchParams({select:'role',id:'eq.'+user.id,limit:'1'});
    const profile=await call('/rest/v1/profiles?'+params.toString());
    if(!profile.ok)return 'preserved';
    const rows=await profile.json() as Array<{role?:unknown}>;
    if(!Array.isArray(rows)||rows.length!==1||rows[0].role!=='citizen')return 'preserved';
    // Revokes only the exact verified citizen provider session, never the
    // currently signed-in staff session or all sessions for that user.
    let revoked=false;
    try { revoked=(await call('/auth/v1/logout?scope=local','POST')).ok; } catch { /* remove local citizen credentials even if upstream fails */ }
    return remove(revoked?'retired':'retired-local-only');
  }catch{return 'unavailable';}
}

let inFlight:Promise<Retirement>|undefined;
export function migrateLegacyCitizenSession(verifiedCitizenId?:string):Promise<Retirement> {
  if(typeof window==='undefined'||!import.meta.env.PROD||import.meta.env.VITE_CITIZEN_COOKIE_SESSIONS!=='true')return Promise.resolve('absent');
  if(inFlight)return inFlight.then(result=>verifiedCitizenId&&result==='preserved'?migrateLegacyCitizenSession(verifiedCitizenId):result);
  try {
    inFlight=retireLegacyCitizenSession({storage:window.localStorage,origin:import.meta.env.VITE_SUPABASE_URL??'',anonKey:import.meta.env.VITE_SUPABASE_ANON_KEY??'',verifiedCitizenId}).finally(()=>{inFlight=undefined;});
    return inFlight;
  }catch{return Promise.resolve('unavailable');}
}
