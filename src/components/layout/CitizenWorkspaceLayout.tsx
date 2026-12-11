import React,{Suspense} from 'react';
import {Outlet} from 'react-router-dom';
import {PublicHeader} from './PublicHeader';
import {CitizenWorkspaceSessionProvider,CitizenWorkspaceSkeleton} from '../../features/auth/CitizenWorkspaceSession';

// Utility pages share a persistent header and session context. No cinematic
// transition, forced remount, stacked scrolling or oversized footer here.
export function CitizenWorkspaceLayout(){
 return <CitizenWorkspaceSessionProvider>
  <div className="citizen-portal flex min-h-screen w-full flex-col bg-[#F7F6F3] text-[#141414] selection:bg-[#681822] selection:text-white">
   <PublicHeader/>
   <main id="citizen-main" tabIndex={-1} className="mx-auto w-full max-w-[1180px] flex-1 px-4 pb-12 pt-24 sm:px-8 sm:pt-28 lg:pt-32">
    <Suspense fallback={<CitizenWorkspaceSkeleton/>}><Outlet/></Suspense>
   </main>
   <footer className="mx-auto w-full max-w-[1180px] px-4 pb-5 sm:px-8"><div className="border-t border-[#E2DDD7] pt-4 text-xs text-[#625D58]">Awaaz-e-Awam</div></footer>
  </div>
 </CitizenWorkspaceSessionProvider>;
}
