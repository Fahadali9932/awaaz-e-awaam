// HIBP Pwned Passwords range API. Only a 5-character hash prefix leaves the server.
import { fetchWithoutRedirects } from '../fetch-without-redirects';

export type PasswordScreen=(password:string)=>Promise<'allowed'|'compromised'|'unavailable'>;
export async function screenNewPassword(password:string,fetcher:typeof fetch=fetch):Promise<'allowed'|'compromised'|'unavailable'>{
 try{
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1',new TextEncoder().encode(password))),b=>b.toString(16).padStart(2,'0')).join('').toUpperCase();
  const response=await fetchWithoutRedirects(fetcher,'https://api.pwnedpasswords.com/range/'+hash.slice(0,5),{headers:{'Add-Padding':'true','User-Agent':'Awaaz-e-Awam password screening'},cache:'no-store',signal:AbortSignal.timeout(5000)});
  if(!response.ok||!response.body)return 'unavailable';
  const reader=response.body.getReader();const decoder=new TextDecoder('utf-8',{fatal:true});let text='',size=0;
  try{while(true){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>256000){await reader.cancel();return 'unavailable';}text+=decoder.decode(part.value,{stream:true});}text+=decoder.decode();}finally{reader.releaseLock();}
  const lines=text.trim().split(/\r?\n/);
  if(!lines.length||lines.some(line=>!/^[A-F0-9]{35}:\d+$/i.test(line)))return 'unavailable';
  return lines.some(line=>line.slice(0,35).toUpperCase()===hash.slice(5)&&Number(line.slice(36))>0)?'compromised':'allowed';
 }catch{return 'unavailable';}
}
