// A second, independent Turnstile proof is enabled only for provider CAPTCHA.
export type BotProof=string|{edge:string;provider:string};
export const providerCaptchaEnabled=import.meta.env.VITE_PROVIDER_CAPTCHA_ENABLED==='true';
export function attachBotProof(headers:Headers,proof?:BotProof){
 if(typeof proof==='string')headers.set('X-Awaaz-Bot-Token',proof);
 else if(proof){headers.set('X-Awaaz-Bot-Token',proof.edge);headers.set('X-Awaaz-Provider-Bot-Token',proof.provider);}
 return headers;
}
