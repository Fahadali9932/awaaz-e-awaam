// Intent-only code prefetch. No account or complaint data is fetched here.
const loaders:Record<string,()=>Promise<unknown>>={
 '/dashboard':()=>import('../features/citizen/CitizenDashboard'),
 '/account':()=>import('../features/citizen/account/CitizenAccountPage'),
 '/submit':()=>import('../features/citizen/ComplaintForm'),
 '/track':()=>import('../features/citizen/ComplaintTracker'),
 '/login':()=>import('../features/auth/LoginPage'),
 '/register':()=>import('../features/auth/RegisterPage'),
};
const started=new Set<string>();
export function prefetchCitizenRoute(path:string){
 const key=path.split(/[?#]/,1)[0];
 const load=loaders[key];
 const connection=(navigator as Navigator&{connection?:{saveData?:boolean;effectiveType?:string}}).connection;
 if(!load||started.has(key)||connection?.saveData||/^(slow-)?2g$/.test(connection?.effectiveType??''))return;
 started.add(key);
 void load().catch(()=>started.delete(key));
}
