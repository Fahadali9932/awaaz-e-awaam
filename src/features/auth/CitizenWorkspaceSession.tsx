import React,{createContext,useContext,useEffect,useState,useCallback} from 'react';
import {useLocation} from 'react-router-dom';
import {citizenCookieSessionsEnabled,citizenSessionApi,subscribeCitizenSession,exchangeCitizenLink,type CookieCitizen} from '../../lib/citizenSessionApi';

type Snapshot={status:'checking'|'authenticated'|'unauthenticated'|'unavailable';citizen:CookieCitizen|null;message?:string};
type WorkspaceSession=Snapshot&{retry:()=>void};
const SessionContext=createContext<WorkspaceSession|null>(null);
export const useCitizenWorkspaceSession=()=>useContext(SessionContext);

// One server-verified UI identity for the two routes in this workspace.
// Never persist it, and never use it to authorize data. The gateway independently
// validates each read/write, expiry, role and revocation. Explicit auth changes
// clear the visible identity immediately; focus and route changes revalidate.
export function CitizenWorkspaceSessionProvider({children}:{children:React.ReactNode}){
 const location=useLocation();
 const code=location.pathname==='/dashboard'?new URLSearchParams(location.search).get('code'):null;
 const [snapshot,setSnapshot]=useState<Snapshot>({status:'checking',citizen:null});
 const [attempt,setAttempt]=useState(0);
 const retry=useCallback(()=>setAttempt(n=>n+1),[]);
 useEffect(()=>{
  if(!citizenCookieSessionsEnabled)return;
  let alive=true,sequence=0;
  const read=async(hide=false)=>{
   const run=++sequence;
   if(hide)setSnapshot({status:'checking',citizen:null});
   try{
    const citizen=await citizenSessionApi.current();
    if(!alive||run!==sequence)return;
    setSnapshot(citizen?{status:'authenticated',citizen}:{status:'unauthenticated',citizen:null});
   }catch{if(alive&&run===sequence)setSnapshot({status:'unavailable',citizen:null});}
  };
  const off=subscribeCitizenSession(reason=>{void read(reason==='changed');});
  if(code){
   setSnapshot({status:'checking',citizen:null});
   void exchangeCitizenLink(code,'signup').then(()=>{if(alive)void read();}).catch(()=>{
    if(alive){++sequence;setSnapshot({status:'unauthenticated',citizen:null,message:'Email link expired. Please sign in again.'});}
   }).finally(()=>{
    if(window.location.pathname==='/dashboard'&&new URLSearchParams(window.location.search).get('code')===code)window.history.replaceState(window.history.state,'',window.location.pathname);
   });
  }else void read(attempt>0);
  return()=>{alive=false;++sequence;off();};
 },[location.pathname,code,attempt]);
 const value={...snapshot,retry};
 return <SessionContext.Provider value={citizenCookieSessionsEnabled?value:null}>{children}</SessionContext.Provider>;
}

// Quiet, noninteractive placeholders; never render private records before authorization.
export function CitizenWorkspaceSkeleton({label='Loading page…'}:{label?:string}){
 return <div role="status" aria-label={label} className="w-full space-y-5 motion-safe:animate-pulse" aria-busy="true">
  <div className="h-9 w-44 max-w-full rounded-lg bg-[#E8E4DF]"/>
  <div className="h-4 w-56 max-w-full rounded bg-[#E8E4DF]"/>
  <div className="rounded-[22px] border border-[#E8E4DF] bg-white p-6 space-y-4">
   <div className="h-5 w-2/5 rounded bg-[#E8E4DF]"/>
   <div className="h-4 w-4/5 rounded bg-[#F0EDE9]"/>
   <div className="h-4 w-3/5 rounded bg-[#F0EDE9]"/>
  </div>
  <div className="h-28 rounded-[22px] border border-[#E8E4DF] bg-white"/>
 </div>;
}
