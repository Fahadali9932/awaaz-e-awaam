// Server only. No browser token exchange. Separate staff D1 database and key.
import { randomIdentifier, hashIdentifier, isSessionIdentifier, sealTokens, openTokens, type ProviderTokens } from '../citizen-session/security';
import type { SessionDatabase } from '../citizen-session/store';
export type StaffRole='head'|'officer'|'admin';
export type StaffScope={role:StaffRole;department:string|null};
export type StaffIdentity=StaffScope&{id:string;email:string;aal:'aal1'|'aal2';fullName?:string;username?:string;mustChangePassword?:boolean};
export type StaffRow={id_hash:string;user_id:string;role:StaffRole;department:string|null;encrypted_tokens:string;idle_expires_at:number;absolute_expires_at:number;version:number;lease_until:number};
const departments=new Set(['kmc','kwsc','kelectric','ssgc','sswmb','sbca']);
const roles=new Set(['head','officer','admin']);
const IDLE=20*60*1000,ABSOLUTE=8*60*60*1000,PENDING=10*60*1000,LEASE=30000;
export function validScope(scope:StaffScope){return roles.has(scope.role)&&(scope.role==='admin'?scope.department===null:typeof scope.department==='string'&&departments.has(scope.department));}
export function sameScope(a:StaffScope,b:StaffScope){return a.role===b.role&&a.department===b.department;}
export function staffCookieName(role:StaffRole,tab?:string){if(!roles.has(role)||tab!==undefined&&!/^[a-f0-9]{32}$/.test(tab))throw Error('Invalid portal');return '__Host-awaaz-staff-'+role+(tab?'-'+tab:'');}
export function staffCookie(role:StaffRole,id:string,tab?:string){if(!isSessionIdentifier(id))throw Error('Invalid session');return staffCookieName(role,tab)+'='+id+'; Path=/; Secure; HttpOnly; SameSite=Strict';}
export function clearStaffCookie(role:StaffRole,tab?:string){return staffCookieName(role,tab)+'=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0';}
export function readStaffCookie(role:StaffRole,header:string|null,tab?:string){const prefix=staffCookieName(role,tab)+'=';const found=(header??'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(prefix));if(found.length!==1)return null;const id=found[0].slice(prefix.length);return isSessionIdentifier(id)?id:null;}
export interface StaffProvider {
 validate(tokens:ProviderTokens,scope:StaffScope):Promise<StaffIdentity|null>;
 refresh(refreshToken:string):Promise<ProviderTokens>;
 revoke(accessToken:string):Promise<void>;
}
export class StaffSessionDenied extends Error{}
export class StaffSessionBusy extends Error{}
export class StaffSessionStore {
 constructor(private db:SessionDatabase){}
 async create(row:StaffRow){await this.db.prepare('INSERT INTO staff_sessions(id_hash,user_id,role,department,encrypted_tokens,idle_expires_at,absolute_expires_at,version,lease_until) VALUES(?,?,?,?,?,?,?,?,?)').bind(row.id_hash,row.user_id,row.role,row.department,row.encrypted_tokens,row.idle_expires_at,row.absolute_expires_at,row.version,row.lease_until).run();}
 read(hash:string){return this.db.prepare('SELECT * FROM staff_sessions WHERE id_hash=?').bind(hash).first<StaffRow>();}
 readForLogout(hash:string,now:number){return this.db.prepare('SELECT * FROM staff_sessions WHERE id_hash=? OR (previous_hash=? AND previous_valid_until>?)').bind(hash,hash,now).first<StaffRow>();}
 async rotate(row:StaffRow,newHash:string,encrypted:string,now:number,absolute:number){return (await this.db.prepare('UPDATE staff_sessions SET id_hash=?,previous_hash=?,previous_valid_until=?,encrypted_tokens=?,version=version+1,lease_until=0,idle_expires_at=MIN(?,?),absolute_expires_at=? WHERE id_hash=? AND version=? AND lease_until>? AND idle_expires_at>? AND absolute_expires_at>?').bind(newHash,row.id_hash,now+LEASE,encrypted,absolute,now+IDLE,absolute,row.id_hash,row.version+1,now,now,now).run()).meta.changes===1;}
 async delete(hash:string,version:number){return (await this.db.prepare('DELETE FROM staff_sessions WHERE id_hash=? AND version=?').bind(hash,version).run()).meta.changes===1;}
 async claim(row:StaffRow,now:number){return (await this.db.prepare('UPDATE staff_sessions SET version=version+1,lease_until=? WHERE id_hash=? AND version=? AND lease_until=0 AND idle_expires_at>? AND absolute_expires_at>?').bind(now+LEASE,row.id_hash,row.version,now,now).run()).meta.changes===1;}
 async finish(row:StaffRow,encrypted:string,now:number,idle:number){return (await this.db.prepare('UPDATE staff_sessions SET encrypted_tokens=?,version=version+1,lease_until=0,idle_expires_at=MIN(absolute_expires_at,?) WHERE id_hash=? AND version=? AND lease_until>? AND idle_expires_at>? AND absolute_expires_at>?').bind(encrypted,now+idle,row.id_hash,row.version+1,now,now,now).run()).meta.changes===1;}
 async touch(row:StaffRow,now:number,idle:number){return (await this.db.prepare('UPDATE staff_sessions SET idle_expires_at=MIN(absolute_expires_at,MAX(idle_expires_at,?)) WHERE id_hash=? AND version=? AND lease_until=0 AND idle_expires_at>? AND absolute_expires_at>?').bind(now+idle,row.id_hash,row.version,now,now).run()).meta.changes===1;}
}
export type StaffView={id:string;email:string;role:StaffRole;department:string|null;aal:'aal1'|'aal2';ready:boolean;fullName?:string;username?:string;mustChangePassword?:boolean};
function view(i:StaffIdentity):StaffView{return {id:i.id,email:i.email,role:i.role,department:i.department,aal:i.aal,ready:i.role==='officer'||i.aal==='aal2',fullName:i.fullName,username:i.username,mustChangePassword:i.mustChangePassword};}
type Active={row:StaffRow;identity:StaffIdentity;tokens:ProviderTokens};
export class StaffSessionService{
 constructor(private store:StaffSessionStore,private provider:StaffProvider,private key:CryptoKey,private clock=Date.now){}
 private async create(tokens:ProviderTokens,identity:StaffIdentity){
  const id=randomIdentifier(),hash=await hashIdentifier(id),now=this.clock();
  const ready=view(identity).ready,absolute=now+(ready?ABSOLUTE:PENDING);
  await this.store.create({id_hash:hash,user_id:identity.id,role:identity.role,department:identity.department,encrypted_tokens:await sealTokens(this.key,hash,tokens),idle_expires_at:Math.min(absolute,now+IDLE),absolute_expires_at:absolute,version:0,lease_until:0});
  return {identifier:id,session:view(identity)};
 }
 async issue(tokens:ProviderTokens,scope:StaffScope){
  if(!validScope(scope)||tokens.expiresAt<=this.clock())throw new StaffSessionDenied();
  const i=await this.provider.validate(tokens,scope);if(!i||!sameScope(i,scope))throw new StaffSessionDenied();
  return this.create(tokens,i);
 }
 private async active(identifier:string,scope:StaffScope):Promise<Active|null>{
  if(!validScope(scope)||!isSessionIdentifier(identifier))return null;
  const hash=await hashIdentifier(identifier),row=await this.store.read(hash),now=this.clock();
  if(!row||!sameScope(row,scope))return null;
  if(row.idle_expires_at<=now||row.absolute_expires_at<=now){await this.store.delete(hash,row.version);return null;}
  if(row.lease_until){if(row.lease_until<=now){await this.store.delete(hash,row.version);return null;}throw new StaffSessionBusy();}
  let tokens:ProviderTokens;
  try{tokens=await openTokens(this.key,hash,row.encrypted_tokens);}catch{await this.store.delete(hash,row.version);return null;}
  if(tokens.expiresAt<=now+60000){
   if(!await this.store.claim(row,now))throw new StaffSessionBusy();
   try{
    tokens=await this.provider.refresh(tokens.refreshToken);
    const i=await this.provider.validate(tokens,scope);
    if(!i||i.id!==row.user_id||!sameScope(i,scope)||tokens.expiresAt<=this.clock())throw new StaffSessionDenied();
    if(!await this.store.finish(row,await sealTokens(this.key,hash,tokens),this.clock(),IDLE))throw new StaffSessionDenied();
    return {row:{...row,version:row.version+2,lease_until:0},identity:i,tokens};
   }catch(e){await this.store.delete(hash,row.version+1);throw e;}
  }
  const i=await this.provider.validate(tokens,scope);
  if(!i||i.id!==row.user_id||!sameScope(i,scope)){await this.store.delete(hash,row.version);return null;}
  if(!await this.store.touch(row,this.clock(),IDLE))throw new StaffSessionBusy();
  return {row,identity:i,tokens};
 }
 async current(identifier:string,scope:StaffScope){const a=await this.active(identifier,scope);return a?view(a.identity):null;}
 // Pending AAL1 tokens are for the explicit MFA handler only, never the data proxy.
 async authorizeMfa(identifier:string,scope:StaffScope){const a=await this.active(identifier,scope);if(!a||scope.role==='officer')throw new StaffSessionDenied();return {identity:view(a.identity),accessToken:a.tokens.accessToken};}
 // Server-internal metadata and token; proxy applies a strict pending-session projection.
 async authorizeForProxy(identifier:string,scope:StaffScope){const a=await this.active(identifier,scope);return a?{identity:view(a.identity),accessToken:a.tokens.accessToken}:null;}
 // Server-internal only: the data gateway must never serialize this result.
 async authorize(identifier:string,scope:StaffScope){const a=await this.active(identifier,scope);if(!a||!view(a.identity).ready)throw new StaffSessionDenied();return {identity:view(a.identity),accessToken:a.tokens.accessToken};}
 // A provider-verified MFA exchange rotates the opaque cookie. The original
 // identifier is consumed before a new one is issued; no tokens go to browser JS.
 async rotateAfterMfa(identifier:string,scope:StaffScope,exchange:(accessToken:string)=>Promise<ProviderTokens>){
  const a=await this.active(identifier,scope);if(!a||scope.role==='officer')throw new StaffSessionDenied();
  if(!await this.store.claim(a.row,this.clock()))throw new StaffSessionBusy();
  let next:ProviderTokens|undefined;
  try{
   next=await exchange(a.tokens.accessToken);
   const i=await this.provider.validate(next,scope);
   if(!i||i.id!==a.identity.id||!sameScope(i,scope)||i.aal!=='aal2'||next.expiresAt<=this.clock())throw new StaffSessionDenied();
   const id=randomIdentifier(),hash=await hashIdentifier(id),now=this.clock();
   if(!await this.store.rotate(a.row,hash,await sealTokens(this.key,hash,next),now,now+ABSOLUTE))throw new StaffSessionDenied();
   return {identifier:id,session:view(i)};
  }catch(e){
   await this.store.delete(a.row.id_hash,a.row.version+1);
   try{await this.provider.revoke((next??a.tokens).accessToken);}catch{/* local state remains revoked */}
   throw e;
  }
 }
 async logout(identifier:string,scope:StaffScope){
  if(!validScope(scope)||!isSessionIdentifier(identifier))return;
  const hash=await hashIdentifier(identifier),row=await this.store.readForLogout(hash,this.clock());if(!row||!sameScope(row,scope))return;
  // Delete regardless of concurrent refresh lease/version, with an owner-bound
  // reread. A racing refresh cannot recreate this identifier.
  for(let n=0;n<3;n++){
   const latest=await this.store.readForLogout(hash,this.clock());if(!latest||!sameScope(latest,scope))return;
   if(await this.store.delete(latest.id_hash,latest.version)){const t=await openTokens(this.key,latest.id_hash,latest.encrypted_tokens);await this.provider.revoke(t.accessToken);return;}
  }
  throw new StaffSessionBusy();
 }
}
