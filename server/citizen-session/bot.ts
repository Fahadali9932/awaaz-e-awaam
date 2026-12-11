import { fetchWithoutRedirects } from '../fetch-without-redirects';

export type CitizenBotAction='login'|'register'|'recover';
export type CitizenBotVerifier=(request:Request,action:CitizenBotAction)=>Promise<boolean>;

// Always validate on the server. Hostname and action prevent a valid token
// from another site or operation being repurposed. Tokens are single-use.
export function createBotVerifier(secret:string,hostname:string,fetcher:typeof fetch=fetch):CitizenBotVerifier {
  if(!secret||!hostname)throw new Error('Missing bot verification configuration');
  return async(request,action)=>{
    const token=request.headers.get('X-Awaaz-Bot-Token')??'';
    if(!token||token.length>2048)return false;
    try{
      const result=await fetchWithoutRedirects(fetcher,'https://challenges.cloudflare.com/turnstile/v0/siteverify',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({secret,response:token}),cache:'no-store',signal:AbortSignal.timeout(8000)
      });
      if(!result.ok)return false;
      const data=await result.json() as {success?:boolean;hostname?:string;action?:string};
      return data.success===true&&data.hostname===hostname&&data.action===action;
    }catch{return false;}
  };
}
